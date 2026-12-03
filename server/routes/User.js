const { rateLimit } = require("../middlewares/rateLimit");
const express = require('express');
const router=express.Router();

//Now importing the controlllers


//Authentication controllers import

const {
    sendOTP,
    signUp,
    login,
    changePassword,
}=require('../controllers/Auth');

//Reset password controllers import


const {
    resetPassword,
    resetPasswordToken
}=require('../controllers/Reset');




//Middlewares import
const {
    auth
}=require('../middlewares/auth');




/**************************************************************************************************************************************** */

/* Authentication Routes */

/************************************************************************************************************ */

router.post("/sendOTP",rateLimit({ max: 5 }),sendOTP);
router.post("/signUp",rateLimit({ max: 10 }),signUp);
router.post("/login",rateLimit({ max: 10, message: "Too many login attempts. Wait 15 minutes and try again." }),login);
const { startDemo, googleLogin } = require("../controllers/Demo");
router.post("/demo", startDemo);
router.post("/google", googleLogin);
router.post("/changePassword",auth,changePassword);

/**************************************************************************************************************************************** */

/* Reset Password Routes */

/************************************************************************************************************ */



router.post("/resetPassword",rateLimit({ max: 10 }),resetPassword);
router.post("/resetPasswordToken",rateLimit({ max: 5 }),resetPasswordToken);

module.exports=router;



