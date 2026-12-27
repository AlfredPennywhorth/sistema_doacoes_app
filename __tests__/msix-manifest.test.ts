import fs from "fs";
import path from "path";

describe("pacote MSIX da Microsoft Store", () => {
  const script = fs.readFileSync(
    path.join(process.cwd(), "scripts", "build-msix.ps1"),
    "utf8",
  );
  const workflow = fs.readFileSync(
    path.join(process.cwd(), ".github", "workflows", "build-msix.yml"),
    "utf8",
  );

  it("declara runFullTrust exigida pelo host runtime do Edge (erro 0x80073D2F)", () => {
    // O modelo PWA hospedado usa uap10:HostRuntimeDependency do Edge;
    // sem a capability runFullTrust o Windows recusa a instalação.
    expect(script).toContain("uap10:HostRuntimeDependency");
    expect(script).toContain(
      'xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"',
    );
    expect(script).toMatch(/IgnorableNamespaces="[^"]*\brescap\b[^"]*"/);
    expect(script).toContain('<rescap:Capability Name="runFullTrust" />');
  });

  it("usa a versão 1.0.2.0 como padrão no script e no workflow", () => {
    expect(script).toContain('[string]$Version = "1.0.2.0"');
    expect(workflow).toContain("default: '1.0.2.0'");
  });
});
