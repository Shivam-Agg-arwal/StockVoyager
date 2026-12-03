// Exchange-traded funds that trade on NSE like shares (quotes checked Dec 2026).
export const ETFS = [
    { symbol: "NIFTYBEES", name: "Nippon India ETF Nifty 50 BeES", kind: "Index", tracks: "NIFTY 50: India's 50 largest companies" },
    { symbol: "SETFNIF50", name: "SBI Nifty 50 ETF", kind: "Index", tracks: "NIFTY 50: India's 50 largest companies" },
    { symbol: "JUNIORBEES", name: "Nippon India ETF Nifty Next 50 Junior BeES", kind: "Index", tracks: "NIFTY Next 50: the 50 companies after the top 50" },
    { symbol: "MID150BEES", name: "Nippon India ETF Nifty Midcap 150", kind: "Index", tracks: "NIFTY Midcap 150: medium-sized companies" },
    { symbol: "HDFCSML250", name: "HDFC Nifty Smallcap 250 ETF", kind: "Index", tracks: "NIFTY Smallcap 250: smaller companies" },
    { symbol: "NV20IETF", name: "ICICI Prudential Nifty 50 Value 20 ETF", kind: "Index", tracks: "NIFTY50 Value 20: 20 value stocks from the NIFTY 50" },
    { symbol: "BANKBEES", name: "Nippon India ETF Nifty Bank BeES", kind: "Sector", tracks: "NIFTY Bank: the biggest banks" },
    { symbol: "ITBEES", name: "Nippon India ETF Nifty IT", kind: "Sector", tracks: "NIFTY IT: software and IT services companies" },
    { symbol: "PHARMABEES", name: "Nippon India Nifty Pharma ETF", kind: "Sector", tracks: "NIFTY Pharma: drug makers" },
    { symbol: "CPSEETF", name: "CPSE ETF", kind: "Sector", tracks: "Large government-owned companies" },
    { symbol: "GOLDBEES", name: "Nippon India ETF Gold BeES", kind: "Gold", tracks: "The price of gold in India" },
    { symbol: "SILVERBEES", name: "Nippon India Silver ETF", kind: "Silver", tracks: "The price of silver in India" },
    { symbol: "MON100", name: "Motilal Oswal Nasdaq 100 ETF", kind: "International", tracks: "Nasdaq 100: big US tech companies" },
    { symbol: "MAFANG", name: "Mirae Asset NYSE FANG+ ETF", kind: "International", tracks: "NYSE FANG+: 10 US tech giants" },
    { symbol: "LIQUIDBEES", name: "Nippon India ETF Nifty 1D Rate Liquid BeES", kind: "Liquid", tracks: "Overnight lending rates; very low risk, like parking cash" },
];
export const ETF_BY = new Map(ETFS.map((e) => [e.symbol, e]));
export const isEtf = (sym) => ETF_BY.has(sym);
