-- Atibaia: CEP 12940000 rejeitado pela SEFIN (E0240). Usar 12943480 (validado em prod).
UPDATE exeq_core.municipal_emission_rules
SET payload_flags = jsonb_set(
  COALESCE(payload_flags, '{}'::jsonb),
  '{endereco_tomador_fallback,zip_code}',
  '"12943480"'::jsonb,
  true
),
updated_at = now()
WHERE ibge_code = '3504107';

UPDATE exeq_core.customers
SET address = jsonb_set(
  COALESCE(address, '{}'::jsonb),
  '{zip_code}',
  '"12943480"'::jsonb,
  true
),
updated_at = now()
WHERE address->>'ibge_code' = '3504107'
  AND replace(COALESCE(address->>'zip_code', ''), '-', '') = '12940000';
