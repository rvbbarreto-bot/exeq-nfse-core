import { useCallback, useMemo } from "react";
import type { SelectOption } from "../SelectField/SelectField.js";
import { Input } from "../../atoms/Input/Input.js";
import { api } from "../../../api/client.js";
import { getToken } from "../../../lib/auth.js";
import { normalizeIbgeInput } from "../../../lib/servico-form.js";
import type { ServicoFormFields } from "../../../lib/servico-form.js";
import {
  formatNationalServiceLabel,
  formatNationalServiceSupportText,
  formatNbsLabel,
  resolveServiceIdFromNationalCode,
  type NationalNbsOption,
  type NationalServiceOption,
} from "../../../lib/national-catalog-ui.js";
import { SelectField } from "../SelectField/SelectField.js";
import { CatalogAutocomplete } from "../CatalogAutocomplete/CatalogAutocomplete.js";

const COUNTRY_OPTIONS: SelectOption[] = [
  { value: "BR", label: "Brasil" },
  { value: "EX", label: "Exterior (não suportado no piloto)" },
];

export type ServicoTabProps = {
  municipioOptions: SelectOption[];
  ibgeCode: string;
  competenceDate: string;
  description: string;
  /** Serviços do tenant — usados para vincular CTN → service_id na emissão. */
  tenantServices: Array<{ id: string; service_code: string }>;
  fields: ServicoFormFields;
  onPatchCore: (patch: {
    ibge_code?: string;
    competence_date?: string;
    description?: string;
  }) => void;
  onPatchDetails: (patch: Partial<ServicoFormFields>) => void;
  onResolvedServiceId: (serviceId: string) => void;
};

export function ServicoTab({
  municipioOptions,
  ibgeCode,
  competenceDate,
  description,
  tenantServices,
  fields,
  onPatchCore,
  onPatchDetails,
  onResolvedServiceId,
}: ServicoTabProps) {
  const ctnSelectedLabel = useMemo(() => {
    if (!fields.codigo_tributacao_nacional) return "";
    if (fields.codigo_tributacao_nacional_descricao) {
      return formatNationalServiceLabel({
        codigo: fields.codigo_tributacao_nacional,
        descricao: fields.codigo_tributacao_nacional_descricao,
      });
    }
    return fields.codigo_tributacao_nacional;
  }, [
    fields.codigo_tributacao_nacional,
    fields.codigo_tributacao_nacional_descricao,
  ]);

  const ctnHelper = useMemo(() => {
    if (!fields.codigo_tributacao_nacional) return null;
    if (!fields.codigo_tributacao_nacional_grupo && !fields.codigo_tributacao_nacional_subgrupo) {
      return ctnSelectedLabel || null;
    }
    return formatNationalServiceSupportText({
      grupo: fields.codigo_tributacao_nacional_grupo,
      subgrupo: fields.codigo_tributacao_nacional_subgrupo,
    });
  }, [
    ctnSelectedLabel,
    fields.codigo_tributacao_nacional,
    fields.codigo_tributacao_nacional_grupo,
    fields.codigo_tributacao_nacional_subgrupo,
  ]);

  const nbsSelectedLabel = useMemo(() => {
    if (!fields.nbs_code) return "";
    if (fields.nbs_descricao) {
      return formatNbsLabel({ codigo: fields.nbs_code, descricao: fields.nbs_descricao });
    }
    return fields.nbs_code;
  }, [fields.nbs_code, fields.nbs_descricao]);

  const fetchNationalServices = useCallback(async (q: string): Promise<NationalServiceOption[]> => {
    const token = getToken();
    if (!token) {
      throw Object.assign(new Error("UNAUTHORIZED"), { status: 401 });
    }
    const res = await api.searchNationalServices(token, q, 20);
    return res.items;
  }, []);

  const fetchNbs = useCallback(async (q: string): Promise<NationalNbsOption[]> => {
    const token = getToken();
    if (!token) {
      throw Object.assign(new Error("UNAUTHORIZED"), { status: 401 });
    }
    const res = await api.searchNbs(token, q, 20);
    return res.items;
  }, []);

  return (
    <div className="space-y-6" data-testid="servico-tab">
      <section className="space-y-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Local da prestação
        </h3>

        <SelectField
          label="País da prestação"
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
            Prestação no exterior ainda não é suportada no piloto. Selecione Brasil para
            continuar.
          </p>
        )}

        <SelectField
          label="Município da prestação (IBGE)"
          options={municipioOptions}
          placeholder=""
          value={ibgeCode}
          onChange={(e) => onPatchCore({ ibge_code: e.target.value })}
          data-testid="wizard-ibge"
        />

        <Input
          label="Competência"
          type="date"
          value={competenceDate}
          onChange={(e) => onPatchCore({ competence_date: e.target.value })}
          data-testid="wizard-competence"
        />
      </section>

      <section className="space-y-4 border-t border-border pt-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Código de tributação e descrição
        </h3>

        <CatalogAutocomplete<NationalServiceOption>
          label="Código de Tributação Nacional"
          value={fields.codigo_tributacao_nacional}
          selectedLabel={ctnSelectedLabel}
          placeholder="Buscar por código ou descrição (ex.: 01.07 ou suporte)"
          data-testid="wizard-national-tax-code"
          helperText={ctnHelper}
          fetchItems={fetchNationalServices}
          getOptionValue={(item) => item.codigo}
          getOptionLabel={formatNationalServiceLabel}
          onSelect={(item) => {
            if (!item) {
              onPatchDetails({
                codigo_tributacao_nacional: "",
                codigo_tributacao_nacional_descricao: "",
                codigo_tributacao_nacional_grupo: "",
                codigo_tributacao_nacional_subgrupo: "",
              });
              onResolvedServiceId("");
              return;
            }
            onPatchDetails({
              codigo_tributacao_nacional: item.codigo,
              codigo_tributacao_nacional_descricao: item.descricao,
              codigo_tributacao_nacional_grupo: item.grupo,
              codigo_tributacao_nacional_subgrupo: item.subgrupo,
            });
            const resolved = resolveServiceIdFromNationalCode(item.codigo, tenantServices);
            onResolvedServiceId(resolved ?? "");
          }}
        />

        {fields.codigo_tributacao_nacional &&
          !resolveServiceIdFromNationalCode(fields.codigo_tributacao_nacional, tenantServices) && (
            <p
              className="rounded-exeq border border-warning-border bg-warning-surface p-3 text-sm text-warning-text"
              role="status"
              data-testid="wizard-national-service-unmapped"
            >
              Não há serviço cadastrado no tenant para este código nacional. Cadastre o item
              correspondente em Master Data (ex.: 1.07) para emitir.
            </p>
          )}

        <fieldset>
          <legend className="exeq-label">
            Caso de imunidade / exportação / não incidência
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
              Não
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
            Imunidade/exportação/não incidência marcada. A tributação municipal na aba
            Valores deve refletir a operação correspondente.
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
          Informar município de incidência do ISSQN diferente da prestação
        </label>

        {fields.incidence_ibge_override ? (
          <Input
            label="Município de incidência (IBGE)"
            inputMode="numeric"
            placeholder="7 dígitos"
            maxLength={7}
            value={fields.incidence_ibge_code}
            onChange={(e) =>
              onPatchDetails({ incidence_ibge_code: normalizeIbgeInput(e.target.value) })
            }
            data-testid="wizard-incidence-ibge"
          />
        ) : (
          <p className="text-sm text-text-secondary" data-testid="wizard-incidence-default">
            Incidência ISSQN = município da prestação ({ibgeCode || "—"}).
          </p>
        )}

        <div>
          <label className="exeq-label" htmlFor="wizard-service-description">
            Descrição do serviço
          </label>
          <textarea
            id="wizard-service-description"
            className="exeq-input min-h-[100px]"
            maxLength={2000}
            value={description}
            onChange={(e) => onPatchCore({ description: e.target.value })}
            data-testid="wizard-description"
            placeholder="Descreva o serviço prestado (obrigatório)"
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
          <CatalogAutocomplete<NationalNbsOption>
            label="Item NBS"
            value={fields.nbs_code}
            selectedLabel={nbsSelectedLabel}
            placeholder="Buscar NBS por código ou descrição"
            data-testid="wizard-nbs"
            fetchItems={fetchNbs}
            getOptionValue={(item) => item.codigo}
            getOptionLabel={formatNbsLabel}
            onSelect={(item) => {
              if (!item) {
                onPatchDetails({ nbs_code: "", nbs_descricao: "" });
                return;
              }
              onPatchDetails({ nbs_code: item.codigo, nbs_descricao: item.descricao });
            }}
          />
          <Input
            label="Nº pedido / OC / OS (B2B)"
            maxLength={120}
            value={fields.purchase_order_number}
            onChange={(e) => onPatchDetails({ purchase_order_number: e.target.value })}
            data-testid="wizard-purchase-order"
          />
          <Input
            label="Nº doc. responsabilidade técnica"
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
            Documento de referência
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
            Informações complementares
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
