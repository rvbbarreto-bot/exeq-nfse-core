import type {
  IntermediarioFields,
  TomadorPersonFields,
} from "./pessoas-form.js";
import type { ServicoFormFields } from "./servico-form.js";
import type { TomadorFormFields } from "./tomador-form.js";
import type { ValoresFormFields } from "./valores-form.js";

export type NFSeWizardForm = {
  provider_id: string;
  customer_id: string;
  service_id: string;
  ibge_code: string;
  competence_date: string;
  amount_display: string;
  description: string;
  fiscal_profile_name: string;
  tomador: TomadorFormFields;
  tomador_person: TomadorPersonFields;
  intermediario: IntermediarioFields;
  servico: ServicoFormFields;
  valores: ValoresFormFields;
};
