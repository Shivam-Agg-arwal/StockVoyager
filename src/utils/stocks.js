// Lookup helpers over the bundled NSE symbol and industry lists.
import { symbolMapping } from "../data/Symbol";
import industries from "../data/industries_data.json";
import { isEtf } from "../data/etfs";
import { isUS } from "../data/usStocks";

const nameBy = new Map(symbolMapping.map((s) => [s.SYMBOL, s.COMPANY_NAME]));
const industryBy = new Map(industries.map((s) => [s.symbol, s.industry]));

export const ALL_STOCKS = symbolMapping;

export const companyName = (sym) => nameBy.get(sym) || String(sym).replace(/\.US$/, "");
export const industryOf = (sym) => (isUS(sym) ? "US stock" : isEtf(sym) ? "Exchange Traded Fund" : industryBy.get(sym) || "Other");

// Broad sectors so a donut has a handful of slices, not 150 industries.
const SECTOR_RULES = [
    [/bank|finance|nbfc|insurance|stockbrok|asset manage|investment|housing finance|fintech|exchange|holding compan|credit/i, "Financials"],
    [/software|computer|it enabled|internet|telecom|digital|data|technology/i, "Technology"],
    [/pharma|hospital|health|diagnostic|medical|bio|drug/i, "Healthcare"],
    [/oil|gas|refiner|petro|power|electric|energy|coal|utilit|renewable|solar/i, "Energy & Utilities"],
    [/steel|iron|metal|alumin|copper|zinc|mining|mineral|cement|chemical|fertili|paper|glass/i, "Materials"],
    [/auto|vehicle|tyre|tractor|two wheeler|car/i, "Auto"],
    [/fmcg|food|beverage|tobacco|cigarette|personal care|consumer|retail|apparel|textile|jewel|hotel|restaurant|media|entertain|e-commerce|paints/i, "Consumer"],
    [/construction|engineering|infra|capital goods|industrial|defence|aerospace|electrical equipment|port|shipping|logistics|airline|transport|realty|real estate/i, "Industrials"],
];
export function sectorOf(sym) {
    if (isUS(sym)) return "US stocks";
    if (isEtf(sym)) return "ETFs";
    const ind = industryOf(sym);
    for (const [re, s] of SECTOR_RULES) if (re.test(ind)) return s;
    return "Other";
}

export const SECTOR_COLORS = {
    Financials: "#006BED",
    Technology: "#0096FF",
    Healthcare: "#1f9d7a",
    "Energy & Utilities": "#7393B3",
    Materials: "#9AA9BF",
    Auto: "#4F7DD1",
    Consumer: "#38B6A0",
    Industrials: "#3E5C80",
    ETFs: "#8FB3E8",
    "US stocks": "#5B6CD9",
    Other: "#C3CEDC",
};
