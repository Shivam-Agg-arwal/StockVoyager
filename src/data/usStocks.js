// US stocks and ETFs tradable in StockVoyager (prices from Finnhub, shown in ₹ and $). Keep in sync with pyserver world.py.
export const US_STOCKS = [
    ["AAPL", "Apple"], ["MSFT", "Microsoft"], ["NVDA", "NVIDIA"], ["GOOGL", "Alphabet (Google)"], ["AMZN", "Amazon"],
    ["META", "Meta Platforms"], ["TSLA", "Tesla"], ["AVGO", "Broadcom"], ["NFLX", "Netflix"], ["AMD", "Advanced Micro Devices"],
    ["ADBE", "Adobe"], ["CRM", "Salesforce"], ["INTC", "Intel"], ["ORCL", "Oracle"], ["COST", "Costco"],
    ["PEP", "PepsiCo"], ["KO", "Coca-Cola"], ["JPM", "JPMorgan Chase"], ["V", "Visa"], ["DIS", "Walt Disney"],
    ["QQQ", "Invesco QQQ (Nasdaq-100 ETF)"], ["SPY", "SPDR S&P 500 ETF"],
].map(([s, name]) => ({ symbol: `${s}.US`, ticker: s, name }));
export const isUS = (sym) => /\.US$/.test(String(sym || ""));
