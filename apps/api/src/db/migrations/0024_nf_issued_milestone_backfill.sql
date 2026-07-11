-- Marco operacional "NF emitida" para emissões já autorizadas (timeline portal).
INSERT INTO exeq_core.nf_issue_event (
  tenant_id, nf_issue_id, from_status, to_status, actor, metadata
)
SELECT
  i.tenant_id,
  i.id,
  'authorized'::exeq_core.nf_issue_status,
  'authorized'::exeq_core.nf_issue_status,
  'backfill-migration',
  jsonb_build_object(
    'milestone', 'nf_issued',
    'numero_nfse', auth_ev.metadata->>'numero_nfse',
    'codigo_verificacao', auth_ev.metadata->>'codigo_verificacao',
    'operator', jsonb_build_object(
      'code', 'NF_ISSUED',
      'title', 'NF emitida',
      'detail',
      CASE
        WHEN auth_ev.metadata->>'numero_nfse' IS NOT NULL
          THEN 'NFS-e emitida (Número ' || (auth_ev.metadata->>'numero_nfse') || ').'
        ELSE 'NFS-e emitida e disponível para o operador.'
      END,
      'action', 'Nenhuma ação necessária.'
    )
  )
FROM exeq_core.nf_issue i
JOIN LATERAL (
  SELECT metadata
  FROM exeq_core.nf_issue_event ev
  WHERE ev.nf_issue_id = i.id AND ev.to_status = 'authorized'
  ORDER BY ev.occurred_at DESC, ev.id DESC
  LIMIT 1
) auth_ev ON true
WHERE i.status = 'authorized'
  AND NOT EXISTS (
    SELECT 1
    FROM exeq_core.nf_issue_event ev2
    WHERE ev2.nf_issue_id = i.id
      AND ev2.metadata->>'milestone' = 'nf_issued'
  );
