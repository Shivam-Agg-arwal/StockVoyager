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
        console.log(info);
        return info;
    }
    catch(error){
        console.log("Error occuring in mail sending config",error);
    }
}