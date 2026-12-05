-- Contrôle de cohérence des numéros de commande (#TER-NNNN) — LECTURE SEULE.
-- À lancer après tout import, restauration de base ou insertion SQL manuelle de commandes.
--
-- Résultat attendu : status = 'ok'. Si status = 'a_realigner', la séquence est en retard
-- sur les données : les prochaines commandes tomberaient sur des numéros déjà pris
-- (l'application réessaie automatiquement, mais il faut réaligner) avec :
--   select setval('orders_ref_seq', <max_existing>);
-- (modification de la base : à faire après validation de la propriétaire).
with existing as (
  select max(substring(ref from '[0-9]+$')::bigint) as max_existing,
         count(*) filter (where ref !~ '^#TER-[0-9]+$') as malformed
  from "Order"
),
seq as (
  select last_value, is_called from orders_ref_seq
)
select
  seq.last_value,
  seq.is_called,
  existing.max_existing,
  existing.malformed,
  case
    when existing.max_existing is null then 'ok'
    when existing.max_existing > seq.last_value then 'a_realigner'
    when existing.max_existing = seq.last_value and not seq.is_called then 'a_realigner'
    else 'ok'
  end as status
from seq, existing;
