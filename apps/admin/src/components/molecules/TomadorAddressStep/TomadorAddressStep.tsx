import { Input } from "../../atoms/Input/Input.js";
import { formatCep } from "../../../lib/masks.js";
import {
  tomadorCepWarning,
  type TomadorFormFields,
} from "../../../lib/tomador-form.js";

export function TomadorAddressStep({
  ibgeCode,
  municipioLabel,
  fields,
  onChange,
}: {
  ibgeCode: string;
  municipioLabel: string;
  fields: TomadorFormFields;
  onChange: (patch: Partial<TomadorFormFields>) => void;
}) {
  const cepWarning = tomadorCepWarning(fields.tomador_zip, ibgeCode);

  return (
    <div className="space-y-4" data-testid="wizard-tomador-step">
      <p className="text-sm text-text-secondary">
        Endereço do tomador na emissão (município da prestação:{" "}
        <strong>{municipioLabel}</strong> · IBGE {ibgeCode}). O CEP será validado contra o
        IBGE para evitar rejeição E0240 na Focus.
      </p>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={fields.override_tomador}
          onChange={(e) => onChange({ override_tomador: e.target.checked })}
          data-testid="wizard-tomador-override"
        />
        Informar endereço do tomador nesta emissão
      </label>

      {fields.override_tomador && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Logradouro"
            value={fields.tomador_street}
            onChange={(e) => onChange({ tomador_street: e.target.value })}
            data-testid="wizard-tomador-street"
          />
          <Input
            label="Número"
            value={fields.tomador_number}
            onChange={(e) => onChange({ tomador_number: e.target.value })}
            data-testid="wizard-tomador-number"
          />
          <Input
            label="Bairro"
            value={fields.tomador_district}
            onChange={(e) => onChange({ tomador_district: e.target.value })}
            data-testid="wizard-tomador-district"
          />
          <Input
            label="CEP"
            inputMode="numeric"
            placeholder="00000-000"
            value={fields.tomador_zip}
            onChange={(e) => onChange({ tomador_zip: formatCep(e.target.value) })}
            data-testid="wizard-tomador-zip"
          />
          <Input
            label="Complemento (opcional)"
            value={fields.tomador_complement}
            onChange={(e) => onChange({ tomador_complement: e.target.value })}
          />
          <Input
            label="UF"
            maxLength={2}
            value={fields.tomador_uf}
            onChange={(e) => onChange({ tomador_uf: e.target.value.toUpperCase() })}
            data-testid="wizard-tomador-uf"
          />
        </div>
      )}

      {cepWarning && (
        <p className="rounded-exeq border border-warning-border bg-warning-surface p-3 text-sm text-warning-text" role="status">
          {cepWarning}
        </p>
      )}

      {!fields.override_tomador && (
        <p className="text-sm text-text-secondary">
          O endereço cadastrado do tomador será usado. Marque a opção acima para sobrescrever
          na emissão.
        </p>
      )}
    </div>
  );
}
