const mongoose = require('mongoose');

const userSchema=new mongoose.Schema({
    firstName:{
        type:String,
        required:true,
        trim:true,
    },
    lastName:{
        type:String,
        required:true,
        trim:true,
    },
    emailID:{
        type:String,
        required:true,
        trim:true,
    },
    password:{
        type:String,
        required:true,
    },
    additionalDetails:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"Profile",
        required:true,
    },
    image:{
        type:String,
        required:true,
    },
    token:{
        type:String,
    },
    expirationTime:{
        type:Date,
    },
    portfolio:[{
        type:mongoose.Schema.Types.ObjectId,
        ref:'Stock'
    }],
    watchList:[{
        type:String,
    }],
    walletBalance:{
        type:Number,
        default:1000000
    },
    portfolioBalance:{
        type:Number,
        default:0
    },
    boughtAmt:{
        type:Number,
        default:0
    },
    createdAt:{
        type:Date,
        default:Date.now,
    },
    transactions:[{
        type:mongoose.Schema.Types.ObjectId,
        ref:'Transaction'
    }],
    portfolioGraph:[{
        type:mongoose.Schema.Types.ObjectId,
        ref:'PortfolioGraphReading'
    }],
    // learning-game credits; every account starts with 10
    credits:{
        type:Number,
        default:10
    },
    // games and milestones finished at least once, e.g. "quiz", "whoGetsMore", "wordSearch"
    achievements:[{
        type:String,
    }],
    // extra named watchlists; the original watchList stays the default "My list"
    watchlists:[{
        name:{ type:String, required:true, trim:true },
        symbols:[{ type:String }],
    }],
    priceAlerts:[{
        symbol:{ type:String, required:true },
        target:{ type:Number, required:true },
        direction:{ type:String, enum:["above","below"], required:true },
        triggeredAt:{ type:Date },
        createdAt:{ type:Date, default:Date.now },
    }],
    savedQuestions:[{
        type:Number,
    }],
    // every credit award, for streaks, daily challenges and the weekly leaderboard
    creditLog:[{
        amount:{ type:Number },
        reason:{ type:String },
        at:{ type:Date, default:Date.now },
    }],
    // money held in IPO applications (counted in net worth until refunded or turned into shares)
    ipoBlocked:{ type:Number, default:0 },
    // trading realism: brokerage, STT and fees on each trade (Settings > Beginner mode turns it off)
    chargesOn:{ type:Boolean, default:true },
    // money goals shown on the dashboard
    goals:[{
        name:{ type:String, required:true, trim:true },
        target:{ type:Number, required:true },
        by:{ type:Date, required:true },
        createdAt:{ type:Date, default:Date.now },
    }],
    // AI questions used today (free-tier fairness): { day: "YYYY-MM-DD" IST, count }
    aiUsage:{ day:{ type:String }, count:{ type:Number, default:0 } },
    // first-run welcome tour finished/skipped
    onboardedAt:{ type:Date },
    // starter missions already rewarded
    missionsDone:[{ type:String }],
    // IST dates (YYYY-MM-DD) whose daily challenge bonus was claimed
    challengeClaims:[{ type:String }],
});

// Secrets never leave the server, whatever endpoint sends a user back
userSchema.set("toJSON", {
    transform: (doc, ret) => {
        delete ret.password;
        delete ret.token;
        delete ret.expirationTime;
        return ret;
    },
});

module.exports=mongoose.model("User",userSchema);