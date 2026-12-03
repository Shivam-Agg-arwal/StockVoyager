// Kept for existing callers; the dialog itself lives in OrderSheet.
import React from "react";
import OrderSheet from "./OrderSheet";

export default function SellingModal({ stockData, setSellingModal }) {
    return (
        <OrderSheet side="Sell" symbol={stockData.symbol} price={Number(stockData.current_price)}
            holding={Number(stockData.holding ?? stockData.quantity) || 0} avg={Number(stockData.avg_buy_price) || 0}
            onClose={() => setSellingModal(null)} />
    );
}
