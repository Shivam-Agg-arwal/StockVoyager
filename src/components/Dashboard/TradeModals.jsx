// Opens the existing Buy / Sell modals from any page with the right props.
import React, { useState } from "react";
import BuyingModal from "./StockView/BuyingModal";
import SellingModal from "./StockView/SellingModal";

export function useTradeModals() {
    const [buy, setBuy] = useState(null);
    const [sell, setSell] = useState(null);
    const openBuy = (symbol, price) => price && setBuy({ symbol, current_price: price });
    const openSell = (h) =>
        h.quote && setSell({ symbol: h.symbol, current_price: h.quote, avg_buy_price: h.avg, holding: h.qty, quantity: h.qty });
    const modals = (
        <>
            {buy && <BuyingModal stockData={buy} setbuyingmodal={setBuy} />}
            {sell && <SellingModal stockData={sell} setSellingModal={setSell} />}
        </>
    );
    return { openBuy, openSell, modals };
}
