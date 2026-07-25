import type { PersonLocation } from "@exeq/shared";
import type { ProviderListItem } from "../../../api/client.js";
import { formatCpfCnpj } from "../../../lib/masks.js";
import type {
  IntermediarioFields,
  TomadorPersonFields,
} from "../../../lib/pessoas-form.js";
import type { TomadorFormFields } from "../../../lib/tomador-form.js";
import { Input } from "../../atoms/Input/Input.js";
import { SelectField, type SelectOption } from "../SelectField/SelectField.js";
import { TomadorAddressStep } from "../TomadorAddressStep/TomadorAddressStep.js";

const LOCATION_OPTIONS: { value: PersonLocation; label: string }[] = [
  { value: "nao_informado", label: "Não informado" },
  { value: "brasil", label: "Brasil" },
  { value: "exterior", label: "Exterior" },
];

function LocationRadioGroup({
  legend,
  name,
  value,
  onChange,
  testIdPrefix,
}: {
  legend: string;
  name: string;
  value: PersonLocation;
  onChange: (value: PersonLocation) => void;
  testIdPrefix: string;
}) {
  return (
    <fieldset>
      <legend className="exeq-label">{legend}</legend>
      <div className="flex flex-wrap gap-4">
        {LOCATION_OPTIONS.map((opt) => (
          <label key={opt.value} className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={value === opt.value}
              onChange={() => onChange(opt.value)}
              data-testid={`${testIdPrefix}-${opt.value}`}
            />
            {opt.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export type PessoasTabProps = {
  providerOptions: SelectOption[];
  customerOptions: SelectOption[];
  serviceOptions: SelectOption[];
  selectedProvider?: ProviderListItem;
  providerId: string;
  customerId: string;
  serviceId: string;
  ibgeCode: string;
  municipioLabel: string;
  tomadorAddress: TomadorFormFields;
  tomadorPerson: TomadorPersonFields;
  intermediario: IntermediarioFields;
  onSelectProvider: (id: string) => void;
  onSelectCustomer: (id: string) => void;
  onSelectService: (id: string) => void;
  onPatchTomadorAddress: (patch: Partial<TomadorFormFields>) => void;
  onPatchTomadorPerson: (patch: Partial<TomadorPersonFields>) => void;
  onPatchIntermediario: (patch: Partial<IntermediarioFields>) => void;
};

export function PessoasTab({
  providerOptions,
  customerOptions,
  serviceOptions,
  selectedProvider,
  providerId,
  customerId,
  serviceId,
  ibgeCode,
  municipioLabel,
  tomadorAddress,
  tomadorPerson,
  intermediario,
  onSelectProvider,
  onSelectCustomer,
  onSelectService,
  onPatchTomadorAddress,
  onPatchTomadorPerson,
  onPatchIntermediario,
}: PessoasTabProps) {
  const tomadorLocation = tomadorPerson.tomador_location;
  const intermediarioLocation = intermediario.intermediario_location;
  const showTomadorAvulso = tomadorLocation !== "nao_informado";

  return (
    <div className="space-y-6" data-testid="pessoas-tab">
      <section className="space-y-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Emitente da NFS-e
        </h3>
        <SelectField
          label="Prestador"
          options={providerOptions}
          value={providerId}
          onChange={(e) => onSelectProvider(e.target.value)}
          data-testid="wizard-provider"
        />
        {selectedProvider && (
          <dl
            className="grid gap-2 rounded-exeq border border-border bg-surface-secondary p-3 text-sm sm:grid-cols-3"
            data-testid="wizard-provider-info"
          >
            <div>
              <dt className="text-text-secondary">CNPJ</dt>
              <dd>{formatCpfCnpj(selectedProvider.document)}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">Regime de apuracao</dt>
              <dd>{selectedProvider.tax_regime}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">Inscricao municipal</dt>
              <dd>{selectedProvider.municipal_registration ?? "—"}</dd>
            </div>
          </dl>
        )}
        <SelectField
          label="Servico"
          options={serviceOptions}
          value={serviceId}
          onChange={(e) => onSelectService(e.target.value)}
          data-testid="wizard-service"
        />
      </section>

      <section className="space-y-4 border-t border-border pt-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Tomador do servico
        </h3>

        <LocationRadioGroup
          legend="Onde o tomador esta localizado?"
          name="tomador-location"
          value={tomadorLocation}
          onChange={(value) => onPatchTomadorPerson({ tomador_location: value })}
          testIdPrefix="wizard-tomador-location"
        />

        <SelectField
          label="Tomador (cliente cadastrado)"
          options={customerOptions}
          value={customerId}
          onChange={(e) => onSelectCustomer(e.target.value)}
          data-testid="wizard-customer"
        />

        {showTomadorAvulso && (
          <div className="space-y-4" data-testid="wizard-tomador-avulso">
            <p className="text-sm text-text-secondary">
              Dados avulsos abaixo sobrescrevem o cadastro do cliente nesta emissao.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Documento (CPF/CNPJ)"
                inputMode="numeric"
                value={tomadorPerson.tomador_document}
                onChange={(e) =>
                  onPatchTomadorPerson({ tomador_document: formatCpfCnpj(e.target.value) })
                }
                data-testid="wizard-tomador-document"
              />
              <Input
                label="Nome / Razao social"
                value={tomadorPerson.tomador_name}
                onChange={(e) => onPatchTomadorPerson({ tomador_name: e.target.value })}
                data-testid="wizard-tomador-name"
              />
              <Input
                label="E-mail (opcional)"
                type="email"
                value={tomadorPerson.tomador_email}
                onChange={(e) => onPatchTomadorPerson({ tomador_email: e.target.value })}
                data-testid="wizard-tomador-email"
              />
              <Input
                label="Telefone (opcional)"
                inputMode="tel"
                value={tomadorPerson.tomador_phone}
                onChange={(e) => onPatchTomadorPerson({ tomador_phone: e.target.value })}
                data-testid="wizard-tomador-phone"
              />
            </div>

            {tomadorLocation === "exterior" && (
              <div className="grid gap-4 sm:grid-cols-2" data-testid="wizard-tomador-exterior">
                <Input
                  label="Pais"
                  value={tomadorPerson.tomador_country_name}
                  onChange={(e) =>
                    onPatchTomadorPerson({ tomador_country_name: e.target.value })
                  }
                  data-testid="wizard-tomador-country"
                />
                <Input
                  label="Codigo do pais (opcional)"
                  placeholder="Ex.: US"
                  maxLength={8}
                  value={tomadorPerson.tomador_country_code}
                  onChange={(e) =>
                    onPatchTomadorPerson({
                      tomador_country_code: e.target.value.toUpperCase(),
                    })
                  }
                  data-testid="wizard-tomador-country-code"
                />
              </div>
            )}
          </div>
        )}

        <TomadorAddressStep
          ibgeCode={ibgeCode}
          municipioLabel={municipioLabel}
          fields={tomadorAddress}
          onChange={onPatchTomadorAddress}
        />
      </section>

      <section className="space-y-4 border-t border-border pt-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Intermediario (opcional)
        </h3>

        <LocationRadioGroup
          legend="Onde o intermediario esta localizado?"
          name="intermediario-location"
          value={intermediarioLocation}
          onChange={(value) => onPatchIntermediario({ intermediario_location: value })}
          testIdPrefix="wizard-intermediario-location"
        />

        {intermediarioLocation !== "nao_informado" && (
          <div className="grid gap-4 sm:grid-cols-2" data-testid="wizard-intermediario-fields">
            <Input
              label="Documento (CPF/CNPJ)"
              inputMode="numeric"
              value={intermediario.intermediario_document}
              onChange={(e) =>
                onPatchIntermediario({
                  intermediario_document: formatCpfCnpj(e.target.value),
                })
              }
              data-testid="wizard-intermediario-document"
            />
            <Input
              label="Nome / Razao social"
              value={intermediario.intermediario_name}
              onChange={(e) => onPatchIntermediario({ intermediario_name: e.target.value })}
              data-testid="wizard-intermediario-name"
            />
            <Input
              label="E-mail (opcional)"
              type="email"
              value={intermediario.intermediario_email}
              onChange={(e) => onPatchIntermediario({ intermediario_email: e.target.value })}
              data-testid="wizard-intermediario-email"
            />
            <Input
              label="Telefone (opcional)"
              inputMode="tel"
              value={intermediario.intermediario_phone}
              onChange={(e) => onPatchIntermediario({ intermediario_phone: e.target.value })}
              data-testid="wizard-intermediario-phone"
            />
            {intermediarioLocation === "exterior" && (
              <Input
                label="Pais"
                value={intermediario.intermediario_country_name}
                onChange={(e) =>
                  onPatchIntermediario({ intermediario_country_name: e.target.value })
                }
                data-testid="wizard-intermediario-country"
              />
            )}
          </div>
        )}
      </section>
    </div>
  );
}
