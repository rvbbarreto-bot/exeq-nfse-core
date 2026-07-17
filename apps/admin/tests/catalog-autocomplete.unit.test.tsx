import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CatalogAutocomplete } from "../src/components/molecules/CatalogAutocomplete/CatalogAutocomplete.js";

afterEach(() => {
  cleanup();
});

describe("CatalogAutocomplete", () => {
  it("busca apos digitacao e seleciona item", async () => {
    const fetchItems = vi.fn().mockResolvedValue([
      { codigo: "01.07.01", descricao: "Suporte tecnico" },
    ]);
    const onSelect = vi.fn();

    render(
      <CatalogAutocomplete
        label="Código"
        value=""
        data-testid="ac"
        debounceMs={50}
        fetchItems={fetchItems}
        getOptionValue={(i) => i.codigo}
        getOptionLabel={(i) => `${i.codigo} - ${i.descricao}`}
        onSelect={onSelect}
      />,
    );

    fireEvent.focus(screen.getByTestId("ac"));
    fireEvent.change(screen.getByTestId("ac"), { target: { value: "01.07" } });

    await waitFor(() => expect(fetchItems).toHaveBeenCalledWith("01.07"), { timeout: 2000 });
    await waitFor(() => expect(screen.getByTestId("ac-list")).toBeTruthy());

    fireEvent.click(screen.getByTestId("ac-option-01.07.01"));
    expect(onSelect).toHaveBeenCalledWith({
      codigo: "01.07.01",
      descricao: "Suporte tecnico",
    });
  });

  it("limpa selecao quando input fica vazio", () => {
    const onSelect = vi.fn();
    render(
      <CatalogAutocomplete
        label="NBS"
        value="10101"
        selectedLabel="10101 - Edificacoes"
        data-testid="nbs"
        debounceMs={50}
        fetchItems={async () => []}
        getOptionValue={(i: { codigo: string }) => i.codigo}
        getOptionLabel={(i: { codigo: string; descricao: string }) =>
          `${i.codigo} - ${i.descricao}`
        }
        onSelect={onSelect}
      />,
    );

    fireEvent.change(screen.getByTestId("nbs"), { target: { value: "" } });
    expect(onSelect).toHaveBeenCalledWith(null);
  });
});
