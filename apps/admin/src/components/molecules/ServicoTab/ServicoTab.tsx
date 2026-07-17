import type { SelectOption } from "../SelectField/SelectField.js";
import { Input } from "../../atoms/Input/Input.js";
import { normalizeIbgeInput } from "../../../lib/servico-form.js";
import type { ServicoFormFields } from "../../../lib/servico-form.js";
import { SelectField } from "../SelectField/SelectField.js";

const COUNTRY_OPTIONS: SelectOption[] = [
  { value: "BR", label: "Brasil" },
  { value: "EX", label: "Exterior (nao suportado no piloto)" },
];

export type ServicoTabProps = {
  municipioOptions: SelectOption[];
  ibgeCode: string;
  competenceDate: string;
  description: string;
  selectedServiceLabel?: string;
  fields: ServicoFormFields;
  onPatchCore: (patch: {
    ibge_code?: string;
    competence_date?: string;
    description?: string;
  }) => void;
  onPatchDetails: (patch: Partial<ServicoFormFields>) => void;
};

export function ServicoTab({
  municipioOptions,
  ibgeCode,
  competenceDate,
  description,
  selectedServiceLabel,
  fields,
  onPatchCore,
  onPatchDetails,
}: ServicoTabProps) {
  return (
    <div className="space-y-6" data-testid="servico-tab">
      <section className="space-y-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Local da prestacao
        </h3>

        <SelectField
          label="Pais da prestacao"
          options={COUNTRY_OPTIONS}
          placeholder=""
          value={fields.prestacao_country}
          onChange={(e) =>
            onPatchDetails({
              prestacao_country: e.target.value === "EX" ? "EX" : "BR",
            })
          }
          data-testid="wizard-prestacao-country"
        />

        {fields.prestacao_country === "EX" && (
          <p
            className="rounded-exeq border border-warning-border bg-warning-surface p-3 text-sm text-warning-text"
            role="status"
            data-testid="wizard-prestacao-exterior-warning"
          >
            Prestacao no exterior ainda nao e suportada no piloto. Selecione Brasil para
            continuar.
          </p>
        )}

        <SelectField
          label="Municipio da prestacao (IBGE)"
          options={municipioOptions}
          placeholder=""
          value={ibgeCode}
          onChange={(e) => onPatchCore({ ibge_code: e.target.value })}
          data-testid="wizard-ibge"
        />

        <Input
          label="Competencia"
          type="date"
          value={competenceDate}
          onChange={(e) => onPatchCore({ competence_date: e.target.value })}
          data-testid="wizard-competence"
        />
      </section>

      <section className="space-y-4 border-t border-border pt-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Codigo de tributacao e descricao
        </h3>

        {selectedServiceLabel ? (
          <dl
            className="rounded-exeq border border-border bg-surface-secondary p-3 text-sm"
            data-testid="wizard-service-readonly"
          >
            <dt className="text-text-secondary">Codigo de tributacao nacional</dt>
            <dd>{selectedServiceLabel}</dd>
          </dl>
        ) : (
          <p className="text-sm text-warning-text" data-testid="wizard-service-missing">
            Selecione o servico na aba Pessoas antes de avancar.
          </p>
        )}

        <fieldset>
          <legend className="exeq-label">
            Caso de imunidade / exportacao / nao incidencia
          </legend>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="service-tax-exception"
                checked={fields.service_tax_exception === false}
                onChange={() => onPatchDetails({ service_tax_exception: false })}
                data-testid="wizard-tax-exception-nao"
              />
              Nao
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="service-tax-exception"
                checked={fields.service_tax_exception === true}
                onChange={() => onPatchDetails({ service_tax_exception: true })}
                data-testid="wizard-tax-exception-sim"
              />
              Sim
            </label>
          </div>
        </fieldset>

        {fields.service_tax_exception === true && (
          <p
            className="text-sm text-text-secondary"
            data-testid="wizard-tax-exception-hint"
          >
            Imunidade/exportacao/nao incidencia marcada. A tributacao municipal na aba
            Valores deve refletir a operacao correspondente.
          </p>
        )}

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={fields.incidence_ibge_override}
            onChange={(e) =>
              onPatchDetails({
                incidence_ibge_override: e.target.checked,
                incidence_ibge_code: e.target.checked ? fields.incidence_ibge_code : "",
              })
            }
            data-testid="wizard-incidence-override"
          />
          Informar municipio de incidencia do ISSQN diferente da prestacao
        </label>

        {fields.incidence_ibge_override ? (
          <Input
            label="Municipio de incidencia (IBGE)"
            inputMode="numeric"
            placeholder="7 digitos"
            maxLength={7}
            value={fields.incidence_ibge_code}
            onChange={(e) =>
              onPatchDetails({ incidence_ibge_code: normalizeIbgeInput(e.target.value) })
            }
            data-testid="wizard-incidence-ibge"
          />
        ) : (
          <p className="text-sm text-text-secondary" data-testid="wizard-incidence-default">
            Incidencia ISSQN = municipio da prestacao ({ibgeCode || "—"}).
          </p>
        )}

        <div>
          <label className="exeq-label" htmlFor="wizard-service-description">
            Descricao do servico
          </label>
          <textarea
            id="wizard-service-description"
            className="exeq-input min-h-[100px]"
            maxLength={2000}
            value={description}
            onChange={(e) => onPatchCore({ description: e.target.value })}
            data-testid="wizard-description"
            placeholder="Descreva o servico prestado (obrigatorio)"
          />
          <p className="mt-1 text-xs text-text-secondary">
            {description.trim().length}/2000 caracteres
          </p>
        </div>
      </section>

      <section className="space-y-4 border-t border-border pt-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Complementares (opcional)
        </h3>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Item NBS"
            placeholder="Ex.: 115013000"
            maxLength={20}
            value={fields.nbs_code}
            onChange={(e) => onPatchDetails({ nbs_code: e.target.value })}
            data-testid="wizard-nbs"
          />
          <Input
            label="Nº pedido / OC / OS (B2B)"
            maxLength={120}
            value={fields.purchase_order_number}
            onChange={(e) => onPatchDetails({ purchase_order_number: e.target.value })}
            data-testid="wizard-purchase-order"
          />
          <Input
            label="Nº doc. responsabilidade tecnica"
            maxLength={120}
            value={fields.technical_responsibility_doc}
            onChange={(e) =>
              onPatchDetails({ technical_responsibility_doc: e.target.value })
            }
            data-testid="wizard-tech-doc"
          />
        </div>

        <div>
          <label className="exeq-label" htmlFor="wizard-reference-doc">
            Documento de referencia
          </label>
          <textarea
            id="wizard-reference-doc"
            className="exeq-input min-h-[72px]"
            maxLength={2000}
            value={fields.reference_doc}
            onChange={(e) => onPatchDetails({ reference_doc: e.target.value })}
            data-testid="wizard-reference-doc"
          />
        </div>

        <div>
          <label className="exeq-label" htmlFor="wizard-additional-info">
            Informacoes complementares
          </label>
          <textarea
            id="wizard-additional-info"
            className="exeq-input min-h-[72px]"
            maxLength={2000}
            value={fields.additional_info}
            onChange={(e) => onPatchDetails({ additional_info: e.target.value })}
            data-testid="wizard-additional-info"
          />
        </div>
      </section>
    </div>
  );
}
