const nodemailer=require('nodemailer');
require("dotenv").config();
exports.mailSender=async(email,title,body)=>{
    try{
        if(!process.env.MAIL_HOST){
            console.log(`[mail disabled] to=${email} subject="${title}" body=${body}`);
            return null;
        }
        const transporter=nodemailer.createTransport({
            host:process.env.MAIL_HOST,
            auth:{
                user:process.env.MAIL_USER,
                pass:process.env.MAIL_PASS,
            }
        });
        const info=await transporter.sendMail({
            from:`StockVoyager <${process.env.MAIL_FROM || process.env.MAIL_USER}>`,
            to:`${email}`,
            subject:`${title}`,
            html:`${body}`
        })
        // the subject can contain the sign-up code, so it isn't logged
        console.log(`Email sent (${info.response || "ok"})`);
        return info;
    }
    catch(error){
        console.log("Email couldn't be sent:", error.code || "", error.response || error.message);
        // let the caller tell the user, instead of pretending the email went out
        const e = new Error("MAIL_FAILED");
        e.code = "MAIL_FAILED";
        throw e;
    }
}