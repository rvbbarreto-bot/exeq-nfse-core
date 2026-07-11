import { AppShell } from "../components/AppShell.js";
import { NFSeWizard } from "../components/organisms/NFSeWizard/NFSeWizard.js";
import { PortalPage } from "../components/PortalPage.js";
import { PortalPageHeader } from "../components/PortalPageHeader.js";

export function NFSeNewPage() {
  return (
    <AppShell>
      <PortalPage>
        <PortalPageHeader
          title="Nova emissao NFS-e"
          description="Wizard guiado com preview fiscal antes do envio a Focus."
        />
        <NFSeWizard />
      </PortalPage>
    </AppShell>
  );
}
