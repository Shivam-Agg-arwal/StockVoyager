const mongoose = require('mongoose');
const { mailSender } = require('../utils/MailSender');
const { emailTemplate } = require('../utils/emailTemplate');

const otpSchema=new mongoose.Schema({
    email:{
        type:String,
        required:true,
    },
    otp:{
        type:String,
    },
    // wrong guesses so far
    attempts:{ type:Number, default:0 },
    createdAt:{
        type:Date,
        default:Date.now,
        expires:60*5,
    },
});

// function to send verification email
async function sendVerificationEmail(email,otp){
    try{
        await mailSender(email, `${otp} is your StockVoyager code`, emailTemplate("Verify your email", `<p>Use this code to finish signing up. It works for 5 minutes.</p><p style="font-size:32px;font-weight:700;letter-spacing:8px;margin:20px 0;color:#0e1a2e">${otp}</p><p style="color:#5d6b82;font-size:13px">If you didn't try to sign up, you can ignore this email.</p>`));
    }
    catch(error){
        console.log("Error occured while sending email ",error);
    }
}
// pre middleware to call verfication function :before saving
otpSchema.pre("save",async function(next){
    if (this.isNew) await sendVerificationEmail(this.email,this.otp);
    next();
})

module.exports=mongoose.model("OTP",otpSchema);