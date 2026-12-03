const mongoose = require('mongoose');

const transactionSchema=new mongoose.Schema({
    user:{
        type:mongoose.Schema.Types.ObjectId,
        ref:'User',
        required:true,
    },
    stockSymbol:{
        type:String,
        required:true,
    },
    quantity:{
        type:Number,
        required:true,
    },
    price:{
        type:Number,
        required:true,
    },
    tradeValue:{
        type:Number,
        required:true,
    },
    orderDate:{
        type:Date,
        default:Date.now,
    },
    orderType:{
        type:String,
        // Buy/Sell are trades; the rest are wallet events shown in history
        enum:["Buy","Sell","Dividend","Bonus","Split","IPO","Refund"]
    },
    // brokerage, taxes and fees for this trade (0 when charges are off)
    charges:{ type:Number, default:0 },
    chargeItems:[{ label:String, amount:Number, _id:false }],
    // short explanation for non-trade entries, e.g. "Dividend ₹8 per share"
    note:{ type:String },

    //status buy / sell 
    
});

module.exports=mongoose.model("Transaction",transactionSchema);