import modelsData from "../data/models.json";

/** Box price vs current cecotec.pt PVP */
export const UNIT_OFF_PERCENT = 5;
/** Shown and applied on the install line only — not on the whole package */
export const INSTALL_OFF_PERCENT = 15;

/** Previous turnkey minus Cecotec PVP — the install we were selling, before −15% */
const INSTALL_LIST_EUR = {
  "cecotec-9500": 610,
  "cecotec-12800": 660,
  "cecotec-14800": 750,
} as const;

const DUAL_INSTALL_LIST_EUR = 1221;

export function roundEur(amount: number): number {
  return Math.round(amount);
}

export function unitSaleEur(manufacturerEur: number): number {
  return roundEur(manufacturerEur * (1 - UNIT_OFF_PERCENT / 100));
}

export function installSaleEur(installListEur: number): number {
  return roundEur(installListEur * (1 - INSTALL_OFF_PERCENT / 100));
}

export type PricedModel = (typeof modelsData.models)[number] & {
  priceManufacturerEur: number;
  unitEur: number;
  installListEur: number;
  installEur: number;
  packageWasEur: number;
  packageTurnkeyEur: number;
};

export function pricedModels(): PricedModel[] {
  return modelsData.models.map((model) => {
    const priceManufacturerEur = model.priceRetailEur;
    const installListEur = INSTALL_LIST_EUR[model.id as keyof typeof INSTALL_LIST_EUR];
    const unitEur = unitSaleEur(priceManufacturerEur);
    const installEur = installSaleEur(installListEur);
    return {
      ...model,
      priceManufacturerEur,
      unitEur,
      installListEur,
      installEur,
      packageWasEur: priceManufacturerEur + installListEur,
      packageTurnkeyEur: unitEur + installEur,
    };
  });
}

const living = () => pricedModels().find((m) => m.id === "cecotec-12800")!;

export function dualOffer() {
  const unit = living();
  const unitEur = unit.unitEur * 2;
  const installEur = installSaleEur(DUAL_INSTALL_LIST_EUR);
  return {
    unitEur,
    installListEur: DUAL_INSTALL_LIST_EUR,
    installEur,
    packageWasEur: unit.priceManufacturerEur * 2 + DUAL_INSTALL_LIST_EUR,
    packageTurnkeyEur: unitEur + installEur,
  };
}

export function fromPriceEur(): number {
  return Math.min(...pricedModels().map((m) => m.packageTurnkeyEur));
}

/** Group thousands even when the locale leaves 1065 ungrouped. */
export function formatEur(amount: number, locale: "pt" | "en"): string {
  const sep = locale === "en" ? "," : " ";
  const grouped = amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return `${grouped}€`;
}
