// Kept for existing callers; the dialog itself lives in OrderSheet.
import React from "react";
import OrderSheet from "./OrderSheet";

export default function BuyingModal({ stockData, setbuyingmodal }) {
    return <OrderSheet side="Buy" symbol={stockData.symbol} price={Number(stockData.current_price)} onClose={() => setbuyingmodal(null)} />;
}
