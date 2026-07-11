-- Um artefato por tipo (pdf/xml) por emissão.
CREATE UNIQUE INDEX IF NOT EXISTS idx_nf_artifact_issue_kind
  ON exeq_core.nf_artifact (nf_issue_id, kind);
