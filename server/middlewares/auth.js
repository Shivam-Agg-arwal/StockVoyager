const jwt=require("jsonwebtoken");
require("dotenv").config();

//auth middle ware 

exports.auth=async(req,res,next)=>{
    try{
        //extracting token from bearer || cookie || body 
        const token = req.cookies.token || (req.body && req.body.token) || (req.header("Authorization") || "").replace("Bearer ", "");
        if(!token){
            return res.status(401).json({
                success:false,
                message:"TOKEN NOT FOUND",
            })
        }
        
        try{
            //decoding the toekn 
            const decodedtoken=jwt.verify(token,process.env.JWT_SECRET);
            req.user=decodedtoken
        }catch(error){
            return res.status(401).json({
                success:false,
                message:"Error in token",
                toastMessage:"Your session has expired. Log in again.",
                error
            })
        }


        next();
    }
    catch(error){
        console.log("Error occured in authentication middleware",error);
        return res.status(500).json({
            success:false,
            message:"Authentication failed",
        })
    }
}


// Batch/cron endpoints: only callable with the CRON_KEY from server/.env (disabled if unset).
exports.requireCronKey = (req, res, next) => {
    const key = process.env.CRON_KEY;
    if (!key || req.header("x-cron-key") !== key) {
        return res.status(403).json({ success: false, message: "Forbidden" });
    }
    next();
};
