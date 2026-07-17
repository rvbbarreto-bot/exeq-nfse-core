import type { FiscalPreviewResponse } from "@exeq/shared";
import { formatCurrencyInputFromCents } from "../../../lib/masks.js";
import {
  APPROX_TAX_STRATEGY_OPTIONS,
  ISSQN_OPERATION_OPTIONS,
  PIS_COFINS_SITUATION_OPTIONS,
  SPECIAL_TAX_REGIME_OPTIONS,
  WITHHOLDING_TYPE_OPTIONS,
  estimateNetAmountCents,
  type ValoresFormFields,
} from "../../../lib/valores-form.js";
import { Input } from "../../atoms/Input/Input.js";
import { Badge } from "../../atoms/Badge/Badge.js";
import { Spinner } from "../../atoms/Spinner/Spinner.js";
import { SelectField } from "../SelectField/SelectField.js";

function YesNoRadio({
  legend,
  name,
  value,
  onChange,
  testIdPrefix,
}: {
  legend: string;
  name: string;
  value: boolean | null;
  onChange: (value: boolean) => void;
  testIdPrefix: string;
}) {
  return (
    <fieldset>
      <legend className="exeq-label">{legend}</legend>
      <div className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name={name}
            checked={value === false}
            onChange={() => onChange(false)}
            data-testid={`${testIdPrefix}-nao`}
          />
          Não
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name={name}
            checked={value === true}
            onChange={() => onChange(true)}
            data-testid={`${testIdPrefix}-sim`}
          />
          Sim
        </label>
      </div>
    </fieldset>
  );
}

export type ValoresTabProps = {
  amountDisplay: string;
  fiscalProfileName: string;
  fields: ValoresFormFields;
  amountCents: number;
  preview: FiscalPreviewResponse | null;
  previewLoading: boolean;
  previewError: string | null;
  onPatchAmount: (amount_display: string) => void;
  onPatchFiscalProfile: (fiscal_profile_name: string) => void;
  onPatchFields: (patch: Partial<ValoresFormFields>) => void;
};

export function ValoresTab({
  amountDisplay,
  fiscalProfileName,
  fields,
  amountCents,
  preview,
  previewLoading,
  previewError,
  onPatchAmount,
  onPatchFiscalProfile,
  onPatchFields,
}: ValoresTabProps) {
  const netCents = estimateNetAmountCents(amountCents, fields);

  return (
    <div className="space-y-6" data-testid="valores-tab">
      <section className="space-y-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Valores do serviço
        </h3>
        <Input
          label="Valor do serviço prestado (R$)"
          inputMode="decimal"
          placeholder="0,00"
          value={amountDisplay}
          onChange={(e) => onPatchAmount(e.target.value)}
          data-testid="wizard-amount"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Valor recebido pelo intermediário (opcional)"
            inputMode="decimal"
            placeholder="0,00"
            value={fields.intermediary_amount_display}
            onChange={(e) => onPatchFields({ intermediary_amount_display: e.target.value })}
            data-testid="wizard-intermediary-amount"
          />
          <Input
            label="Desconto incondicionado (opcional)"
            inputMode="decimal"
            placeholder="0,00"
            value={fields.unconditioned_discount_display}
            onChange={(e) =>
              onPatchFields({ unconditioned_discount_display: e.target.value })
            }
            data-testid="wizard-discount-unconditioned"
          />
          <Input
            label="Desconto condicionado (opcional)"
            inputMode="decimal"
            placeholder="0,00"
            value={fields.conditioned_discount_display}
            onChange={(e) => onPatchFields({ conditioned_discount_display: e.target.value })}
            data-testid="wizard-discount-conditioned"
          />
          <Input
            label="Perfil fiscal (opcional)"
            placeholder="Perfil Piloto SP (padrão homolog)"
            value={fiscalProfileName}
            onChange={(e) => onPatchFiscalProfile(e.target.value)}
            data-testid="wizard-fiscal-profile"
          />
        </div>
      </section>

      <section className="space-y-4 border-t border-border pt-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Tributação municipal (ISSQN)
        </h3>
        <SelectField
          label="Tributação do ISSQN"
          options={ISSQN_OPERATION_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          placeholder="Selecione..."
          value={fields.issqn_operation}
          onChange={(e) =>
            onPatchFields({
              issqn_operation: e.target.value as ValoresFormFields["issqn_operation"],
            })
          }
          data-testid="wizard-issqn-operation"
        />
        <SelectField
          label="Regime especial de tributação"
          options={[...SPECIAL_TAX_REGIME_OPTIONS]}
          placeholder="Selecione..."
          value={fields.special_tax_regime}
          onChange={(e) => onPatchFields({ special_tax_regime: e.target.value })}
          data-testid="wizard-special-tax-regime"
        />
        <YesNoRadio
          legend="Exigibilidade suspensa"
          name="exigibility-suspended"
          value={fields.exigibility_suspended}
          onChange={(v) => onPatchFields({ exigibility_suspended: v })}
          testIdPrefix="wizard-exigibility"
        />
        <YesNoRadio
          legend="Retenção do ISSQN pelo tomador/intermediário"
          name="issqn-withheld"
          value={fields.issqn_withheld}
          onChange={(v) => onPatchFields({ issqn_withheld: v })}
          testIdPrefix="wizard-issqn-withheld"
        />
        <YesNoRadio
          legend="Benefício municipal"
          name="municipal-benefit"
          value={fields.municipal_benefit}
          onChange={(v) => onPatchFields({ municipal_benefit: v })}
          testIdPrefix="wizard-municipal-benefit"
        />

        {!fields.base_reduction_available ? (
          <p
            className="rounded-exeq border border-border bg-surface-secondary p-3 text-sm text-text-secondary"
            data-testid="wizard-base-reduction-blocked"
          >
            Este município não permite dedução/redução da base de cálculo do ISSQN nesta
            emissão.
          </p>
        ) : (
          <YesNoRadio
            legend="Dedução/redução da base de cálculo"
            name="base-reduction"
            value={fields.base_reduction_applied}
            onChange={(v) => onPatchFields({ base_reduction_applied: v })}
            testIdPrefix="wizard-base-reduction"
          />
        )}
      </section>

      <section className="space-y-4 border-t border-border pt-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Tributação federal (informativa)
        </h3>
        <SelectField
          label="Situação tributária PIS/COFINS"
          options={[...PIS_COFINS_SITUATION_OPTIONS]}
          placeholder="Selecione..."
          value={fields.pis_cofins_situation}
          onChange={(e) => onPatchFields({ pis_cofins_situation: e.target.value })}
          data-testid="wizard-pis-cofins-situation"
        />
        <SelectField
          label="Tipo de retenção PIS/COFINS/CSLL"
          options={[...WITHHOLDING_TYPE_OPTIONS]}
          placeholder="Selecione..."
          value={fields.pis_cofins_csll_withholding_type}
          onChange={(e) =>
            onPatchFields({ pis_cofins_csll_withholding_type: e.target.value })
          }
          data-testid="wizard-withholding-type"
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="IRRF (R$)"
            inputMode="decimal"
            placeholder="0,00"
            value={fields.irrf_display}
            onChange={(e) => onPatchFields({ irrf_display: e.target.value })}
            data-testid="wizard-irrf"
          />
          <Input
            label="Contribuições sociais retidas (R$)"
            inputMode="decimal"
            placeholder="0,00"
            value={fields.social_contributions_display}
            onChange={(e) => onPatchFields({ social_contributions_display: e.target.value })}
            data-testid="wizard-social-contributions"
          />
          <Input
            label="Contribuição previdenciária retida (R$)"
            inputMode="decimal"
            placeholder="0,00"
            value={fields.social_security_display}
            onChange={(e) => onPatchFields({ social_security_display: e.target.value })}
            data-testid="wizard-social-security"
          />
        </div>
      </section>

      <section className="space-y-4 border-t border-border pt-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Tributos aproximados
        </h3>
        <fieldset>
          <legend className="exeq-label">Forma de tratar tributos aproximados</legend>
          <div className="space-y-2">
            {APPROX_TAX_STRATEGY_OPTIONS.map((opt) => (
              <label key={opt.value} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="approx-tax-strategy"
                  checked={fields.approx_tax_strategy === opt.value}
                  onChange={() => onPatchFields({ approx_tax_strategy: opt.value })}
                  data-testid={`wizard-approx-${opt.value}`}
                />
                {opt.label}
              </label>
            ))}
          </div>
        </fieldset>
        {fields.approx_tax_strategy === "simples_nacional_rate" && (
          <Input
            label="Alíquota no Simples Nacional (%)"
            inputMode="decimal"
            placeholder="Ex.: 6,00"
            value={fields.simples_nacional_rate_display}
            onChange={(e) =>
              onPatchFields({ simples_nacional_rate_display: e.target.value })
            }
            data-testid="wizard-simples-rate"
          />
        )}
      </section>

      <section
        className="space-y-3 rounded-exeq border border-border bg-surface-secondary p-4"
        data-testid="wizard-valores-preview"
      >
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold">Prévia fiscal (ao vivo)</h3>
          {previewLoading && <Spinner size="sm" />}
          {preview && (
            <Badge variant={preview.ready_to_emit ? "success" : "warning"}>
              {preview.ready_to_emit ? "Pronto para emitir" : "Pendências"}
            </Badge>
          )}
        </div>

        {previewError && (
          <p className="text-sm text-error-text" data-testid="wizard-valores-preview-error">
            {previewError}
          </p>
        )}

        {preview ? (
          <dl className="grid gap-2 text-sm sm:grid-cols-3" data-testid="wizard-issqn-preview">
            <div>
              <dt className="text-text-secondary">Alíquota ISS</dt>
              <dd>{(preview.tax_breakdown.iss_rate * 100).toFixed(2)}%</dd>
            </div>
            <div>
              <dt className="text-text-secondary">Valor ISSQN</dt>
              <dd>
                {formatCurrencyInputFromCents(preview.tax_breakdown.iss_amount_cents)}
                {preview.tax_breakdown.iss_retained ? " (retido)" : ""}
              </dd>
            </div>
            <div>
              <dt className="text-text-secondary">Base (serviço)</dt>
              <dd>{formatCurrencyInputFromCents(amountCents)}</dd>
            </div>
          </dl>
        ) : (
          !previewLoading && (
            <p className="text-sm text-text-secondary">
              Preencha valor e campos obrigatórios — a prévia recalcula automaticamente.
            </p>
          )
        )}

        <p className="text-sm" data-testid="wizard-net-estimate">
          Valor líquido estimado:{" "}
          <strong>
            {(netCents / 100).toLocaleString("pt-BR", {
              style: "currency",
              currency: "BRL",
            })}
          </strong>
        </p>
      </section>
    </div>
  );
}
