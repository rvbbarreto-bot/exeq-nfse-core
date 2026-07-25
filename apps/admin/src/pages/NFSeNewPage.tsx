import { AppShell } from "../components/AppShell.js";
import { NFSeWizard } from "../components/organisms/NFSeWizard/NFSeWizard.js";
import { PortalPage } from "../components/PortalPage.js";
import { PortalPageHeader } from "../components/PortalPageHeader.js";

export function NFSeNewPage() {
  return (
    <AppShell>
      <PortalPage>
        <PortalPageHeader
          title="Nova emissão NFS-e"
          description="Wizard guiado com prévia fiscal antes do envio à Focus."
        />
        <NFSeWizard />
      </PortalPage>
    </AppShell>
  );
}
