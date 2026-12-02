# Robustesse des numéros de commande (#TER-NNNN) — analyse

> Date : 2026-12-02 · Analyse seule, rien n'a été modifié (ni code, ni base, ni migration).
> Le code cité est celui de la branche `main` (commit `a0b6507`), plus récent que cette worktree.
> Base lue : Supabase de production, en `SELECT` uniquement.

## 1. Diagnostic

### D'où vient le numéro

- `prisma/schema.prisma:185` : `ref String @unique @default(dbgenerated("('#TER-' || nextval('orders_ref_seq'))"))`
- `prisma/migrations/20260713120000_init/migration.sql:10` : `create sequence orders_ref_seq start 2701;`
  (aucune autre migration ne touche la séquence : pas de `setval`, `alter sequence` ni `cycle`).
- `migration.sql:76` : `ref text not null unique default ('#TER-' || nextval('orders_ref_seq'))`.
- Index réel : `Order_ref_key` = `UNIQUE (ref)` — **unicité globale, toutes boutiques confondues** (pas `(tenantId, ref)`).

### État réel en production (lecture seule)

| Mesure | Valeur |
|---|---|
| Type de la séquence | `bigint` |
| START / INCREMENT | 2701 / 1 |
| MAXVALUE | 9 223 372 036 854 775 807 (max bigint) |
| CYCLE | **non** (NO CYCLE) |
| cache | 1 |
| `last_value` | **2719** |
| Commandes existantes | 7 (`#TER-2713` → `#TER-2719`), 1 seule boutique |
| Plus grand numéro existant | 2719 (= `last_value`) |
| Numéros au-dessus de la séquence | **0** |
| Numéros hors format `#TER-<chiffres>` | 0 |

Les numéros 2701–2712 ont été consommés puis supprimés ou annulés : c'est normal, une séquence ne revient
jamais en arrière, même si la transaction échoue.

**Conclusion : aucun doublon n'est possible aujourd'hui.** La séquence est synchronisée avec les données et
sa capacité est pratiquement illimitée (≈ 9,2 × 10¹⁸ ; à 10 000 commandes/jour, il faudrait des milliards
d'années). La colonne `text` n'a pas de limite de longueur, et aucun code ne suppose 4 chiffres (pas de tri
par `ref`, pas de regex `\d{4}`) : passer de `#TER-9999` à `#TER-10000` ne pose aucun problème.

### Code qui écrit `ref` à la main

- **Application : aucun.** Les 3 points de création (`submitWebOrder`, `createCustomOrder`, `encaisserVente`)
  laissent la base générer le numéro.
- **Seed seulement** : `prisma/seed.sql:27-33` insère `#TER-0486` à `#TER-0492` en dur. C'est sans danger
  aujourd'hui (bien en dessous de 2701), mais c'est le seul endroit qui contourne la séquence.
- `scripts/seed-super-admin.ts`, `scripts/backfill-product-variants.ts` : n'écrivent pas de commande.

### D'où pourrait venir un doublon un jour

1. Un import, une restauration ou un `INSERT` SQL manuel avec un `ref` explicite au-dessus de `last_value`.
2. Un `setval` en arrière, ou une séquence recréée (par exemple une base reconstruite depuis les migrations sans resynchronisation).
3. Le passage au multi-boutique : la séquence et l'index sont **globaux**. Ça ne crée pas de doublon, mais
   toutes les boutiques partagent la même numérotation, ce qui sera déroutant pour chacune (« pourquoi ma
   première commande porte le numéro #TER-5832 ? »).

## 2. Que se passe-t-il aujourd'hui en cas de doublon (erreur Prisma P2002)

Aucun code ne traite `P2002` (`git grep P2002` → 0 résultat dans `lib/`, `app/`, `components/`).

| Parcours | Serveur | Interface | Commande perdue ? |
|---|---|---|---|
| Vitrine `submitWebOrder` | `lib/orders/actions.ts:56-115` : tout est dans une `$transaction`, donc le P2002 annule tout (rien n'est écrit, aucun stock n'est touché). `catch` aux lignes 128-131 : le message n'est ni « Produit introuvable… » ni « Quantité invalide », donc l'appel renvoie **« Une erreur est survenue, réessayez. »** | `components/storefront/views/CheckoutView.tsx:89-92` : affiche l'erreur et **garde le panier et la fiche KYC** (`clearCart` n'est appelé qu'en cas de succès, ligne 93) | Pas en base. Mais la cliente voit un message vague et peut abandonner, et **la gérante n'en sait rien** |
| Commande personnalisée `createCustomOrder` | `lib/orders/actions.ts:154-177` en transaction ; `catch {}` aux lignes 190-191 → message générique | `components/orders/CustomOrderModal.tsx:103-106` : toast d'erreur, la fenêtre reste ouverte avec la saisie | Non, la gérante voit l'échec et peut réessayer |
| Caisse POS `encaisserVente` | `lib/pos/actions.ts` : transaction `Serializable` (ligne 239). Le P2002 annule aussi la baisse de stock et les points. `catch` aux lignes 274-285 → message générique | `components/dashboard/screens/PosScreen.tsx:741-744` : toast d'erreur, le panier reste | Non, mais la vendeuse ne sait pas pourquoi ça a échoué |

**Points importants :**

- **Pas de perte silencieuse en base** : la transaction garantit « tout ou rien ». Il n'existe jamais de
  commande à moitié créée ni de stock déduit à tort.
- **Échec silencieux pour la gérante** : aucun `console.error` ni log structuré dans ces `catch`, et aucune
  notification. Une demande web qui échoue n'apparaît nulle part dans le back-office ; seule la cliente le voit.
- **« Réessayez » marche souvent tout seul** : `nextval` est consommé même quand la transaction est annulée,
  donc le nouvel essai obtient le numéro suivant. Si la collision est isolée, le 2ᵉ essai passe. En revanche,
  si un bloc de N numéros a été inséré au-dessus de la séquence, la cliente échouera N fois de suite.
- La page de confirmation utilise `id` (cuid) et non `ref` (`CheckoutView.tsx:95`), donc elle n'est pas concernée.

## 3. Solutions comparées

| | **A. Séquence + garde-fous** | **B. Nouvel essai automatique sur P2002** | **C. Numéro par année** `TER-2026-000123` | **D. Numéro par boutique** (compteur par `tenantId`) | **E. Code court non séquentiel** `TER-7KQ3X9` |
|---|---|---|---|---|---|
| Principe | On garde la séquence `bigint` NO CYCLE (déjà en place). On ajoute un contrôle `max(ref) ≤ last_value` (test/CI ou check au déploiement), un `setval(greatest(...))` dans toute procédure d'import, et le seed lit la séquence au lieu d'écrire en dur | Dans les 3 actions, si `P2002` porte sur `ref`, on relance la transaction (2 à 3 fois). Sinon : log structuré + message clair + notification à la gérante | Compteur par (boutique, année), remis à zéro chaque 1er janvier. Table `OrderCounter` mise à jour par `UPDATE … RETURNING` dans la transaction | Table `OrderCounter(tenantId, next)` incrémentée dans la transaction. Index `UNIQUE (tenantId, ref)`. Préfixe propre à chaque boutique | Identifiant aléatoire de 6 caractères en base32 Crockford (sans O/0/I/1) |
| Robustesse face aux doublons | Bonne si les garde-fous sont respectés ; ne protège pas d'un oubli humain | Très bonne : absorbe toute collision ponctuelle sans intervention | Très bonne (verrou ligne par boutique) | Très bonne (verrou ligne par boutique) | Collisions **probabilistes** → nécessite B de toute façon |
| Capacité | ≈ 9 × 10¹⁸ | Inchangée | 1 million/an/boutique avec 6 chiffres, extensible | Illimitée (`bigint`) | ≈ 1 milliard de combinaisons (32⁶) ; il faut allonger le code avec le volume |
| Lisibilité gérante/cliente | Bonne, inchangée (`#TER-2720`) | Inchangée | Très bonne : l'année se lit directement, pratique pour la compta. Un peu plus long à dicter au téléphone | Bonne ; numérotation qui démarre à 1 pour chaque boutique | Faible : difficile à dicter sur WhatsApp, pas d'ordre chronologique |
| Coût de migration | Faible : **aucune migration de schéma** (test + script) | Faible : **aucune migration**, code seulement (3 actions + 1 helper + tests) | Moyen : nouvelle table + RLS + test + nouveau format ; les anciens `#TER-27xx` restent valides | Moyen : nouvelle table + RLS + test + changement de l'index unique (migration non destructive, mais à confirmer) | Moyen : nouveau générateur ; les anciens numéros coexistent |
| Impact multi-boutique (`tenant_id`) | Mauvais : numérotation partagée par toutes les boutiques | Neutre | Bon (compteur par boutique et par année) | **Excellent** : conçu pour ça | Bon (aucune coordination nécessaire) |
| Contention | Aucune | Aucune | Une ligne verrouillée par boutique (négligeable à ce volume) | Idem | Aucune |

Remarque : les compteurs C et D sont « presque sans trou », mais une transaction annulée laisse quand même un
trou si le compteur est incrémenté avant l'échec. Les trous sont sans conséquence : aucune règle comptable du
projet n'exige une suite continue.

## 4. Recommandation

1. **Maintenant (sans migration) : B, avec la partie « garde-fous » de A.**
   - Un helper unique, par exemple `withOrderRefRetry(fn)` dans `lib/orders/`, qui relance la transaction
     jusqu'à 3 fois sur `Prisma.PrismaClientKnownRequestError` `code === "P2002"` dont la cible contient `ref`.
     Il est utilisé par `submitWebOrder`, `createCustomOrder` et `encaisserVente`.
   - Si les essais sont épuisés : log structuré (`console.error` avec le tenant et le code), message clair
     (« Impossible d'attribuer un numéro de commande, votre panier est conservé. Réessayez dans un instant. »)
     et notification in-app à la gérante pour que l'échec ne reste pas invisible.
   - Ajouter un `console.error` structuré dans les `catch` génériques de ces 3 actions : aujourd'hui, toute
     erreur inattendue y disparaît.
   - Un test (Vitest) qui simule un P2002 et vérifie le nouvel essai, plus un contrôle SQL lecture seule
     `max(ref) ≤ last_value` à lancer après chaque import ou restauration.
   - Le seed ne doit plus écrire `ref` en dur (ou doit faire `setval` juste après).
   → Cela couvre le besoin de la propriétaire, « aucune commande perdue ou rejetée silencieusement »,
     sans aucune migration.

2. **Au passage au multi-boutique : D** (avec éventuellement l'année de C dans le format affiché).
   On garde les anciens `#TER-27xx` tels quels et on démarre le compteur de chaque boutique au-dessus de son
   plus grand numéro existant. L'index devient `UNIQUE (tenantId, ref)`. Les recherches par `ref` filtrent
   déjà par `tenantId` (par exemple `confirmOrder`, `lib/orders/actions.ts:208`), donc ce changement est
   compatible. C'est une migration et un changement de RLS : confirmation obligatoire avant de la faire.

3. **À écarter : E.** Les codes non séquentiels sont peu lisibles pour une cliente qui écrit sur WhatsApp,
   et ils demandent de toute façon B.

La capacité n'est **pas** un problème : la séquence actuelle (`bigint`, NO CYCLE) tient déjà un nombre
pratiquement illimité de commandes. Aucun `ALTER SEQUENCE` n'est nécessaire.

## 5. Mise en œuvre (solution B + garde-fous) — 2026-12-02

La solution B est sur `main` (commit `b20a94d`) :

- `lib/orders/orderRefRetry.ts` : `withOrderRefRetry` rejoue la transaction (3 essais max) sur P2002 visant
  `Order.ref`. Les formats Prisma 7 + `@prisma/adapter-pg` et historique (`meta.target`) sont reconnus. Après
  épuisement, l'erreur `OrderRefExhaustedError` est levée avec un message clair (`ORDER_REF_EXHAUSTED_MESSAGE`).
- Branché dans `submitWebOrder`, `createCustomOrder` et `encaisserVente`. Le test
  `orderRefRetry-coverage.test.ts` vérifie que toute Server Action qui crée une commande passe par ce helper.
- Vitrine : après épuisement, notification « Commande non enregistrée » à la gérante, avec nom et téléphone
  de la cliente pour la recontacter.
- Logs structurés (`lib/orders/logOrderError.ts`) pour les conflits, les épuisements et les échecs inattendus.
- `prisma/seed.sql` réaligne la séquence après ses numéros écrits en dur.
- Contrôles lecture seule après un import ou une restauration :
  - `scripts/sql/check-order-ref-sequence.sql`, à coller dans l'éditeur SQL Supabase ;
  - `npm run check:order-ref` (`scripts/check-order-ref-sequence.ts`), même contrôle en ligne de commande.
    Il sort en code 1 et affiche le correctif `setval` sans jamais l'exécuter.
- Aucune migration, aucune modification RLS, aucune écriture en base.
