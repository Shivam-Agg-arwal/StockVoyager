const User = require("../models/User");
const OTP = require("../models/OTP");
const OtpGenerator = require("otp-generator");
const bcrypt = require("bcryptjs");
const Profile = require("../models/Profile");
const jwt = require("jsonwebtoken");
const { mailSender } = require("../utils/MailSender");
require("dotenv").config();

//Controller for OTP GENERATION :First time registration k time
exports.sendOTP = async (req, res) => {
    try {
        //extract email from request body
        const { email } = req.body;

        //checking if user already registered : then returning him/her
        const UserExist = await User.findOne({ emailID: email });
        if (UserExist) {
            return res.status(400).json({
                success: false,
                message: "User already registered",
                toastMessage: "Email ID already registered",
            });
        }

        // a code sent in the last 30 seconds is still on its way: don't send another (each new code replaces the last)
        const recent = await OTP.findOne({ email, createdAt: { $gt: new Date(Date.now() - 30000) } });
        if (recent) {
            return res.status(200).json({ success: true, message: "OTP already sent", toastMessage: "We just sent you a code. Check your inbox (and spam). You can ask for a new one in 30 seconds." });
        }

        let otp = 0;
        let existingOTP;
        //generating a otp till we get a unique otp
        do {
            otp = OtpGenerator.generate(6, {
                digits: true,
                lowerCaseAlphabets: false,
                upperCaseAlphabets: false,
                specialChars: false,
            });
            existingOTP = await OTP.findOne({ otp });
        } while (existingOTP);

        //storing the otp in the database for the matching task
        const otpPayload = { email, otp };

        const otpBody = await OTP.create(otpPayload);
        return res.status(200).json({
            success: true,
            message: "OTP sent",
            toastMessage: "We've emailed you a 6-digit code. It works for 5 minutes.",
        });
    } catch (error) {
        console.log("OTP could not be sent:", error.code || error.message);
        return res.status(error.code === "MAIL_FAILED" ? 502 : 500).json({
            success: false,
            message: "OTP not sent",
            toastMessage: error.code === "MAIL_FAILED"
                ? "We couldn't send the code email right now. Try again in a minute."
                : "Something went wrong. Try again in a minute.",
        });
    }
};

//signup
exports.signUp = async (req, res) => {
    try {
        //extract data from the body
        const { firstName, lastName, email, password, confirmPassword, otp } =
            req.body;

        //validating if all the fields are filled
        if (!firstName || !lastName || !email || !password || !otp) {
            return res.status(401).json({
                success: false,
                message: "All fields are mandatory",
                toastMessage: "Fill in every field and try again.",
            });
        }

        //checking if confirm password matches the password
        if (confirmPassword !== password) {
            return res.status(400).json({
                success: false,
                message: "Confirm Password do not match the Password",
                toastMessage:
                    "Confirm Password do not the match the New Password",
            });
        }

        //ensuring the user is visiting the first time
        const UserExist = await User.findOne({ emailID: email });
        if (UserExist) {
            return res.status(500).json({
                success: false,
                message: "User already registered",
                toastMessage: "Email ID already registered",
            });
        }
        //extracting out the latest otp
        const recentOtp = await OTP.findOne({ email })
            .sort({ createdAt: -1 })
            .exec();
        //validating the otp
        if (!recentOtp || recentOtp.length == 0) {
            return res.status(500).json({
                success: false,
                message: "OTP NOT FOUND",
                toastMessage: "Something went wrong. Try again in a minute.",
            });
        } //matching the database otp and the entered otp
        else if (recentOtp.otp !== String(otp)) {
            // 5 wrong tries and the code stops working, so it can't be guessed
            const tries = (recentOtp.attempts || 0) + 1;
            if (tries >= 5) await OTP.deleteMany({ email });
            else await OTP.updateOne({ _id: recentOtp._id }, { attempts: tries });
            return res.status(400).json({
                success: false,
                message: "Otp do not match ",
                toastMessage: tries >= 5 ? "Too many wrong codes. Ask for a new one." : `Wrong code. ${5 - tries} tries left.`,
            });
        }
        await OTP.deleteMany({ email });

        //hashing the password by bcrpty for security reasons
        const hashedPassword = await bcrypt.hash(password, 10);

        const profilePayload = {
            gender: null,
            dateOfBirth: null,
            phoneNumber: null,
            about: null,
        };
        //creating a profile id for the user
        const profileResponse = await Profile.create(profilePayload);

        const userPayload = {
            firstName,
            lastName,
            emailID: email,
            password: hashedPassword,
            additionalDetails: profileResponse._id,
            image: `https://api.dicebear.com/8.x/initials/svg?seed=${firstName} ${lastName}`, //image api for initials image
        };
        const userResponse = await User.create(userPayload);

        return res.status(200).json({
            success: true,
            message: "Signup was successfull",
            toastMessage: "Account created. Welcome to StockVoyager!",
            userResponse,
        });
    } catch (error) {
        console.log("Error occured while signup ", error);
        return res.status(500).json({
            success: false,
            message: "Signup failed",
            toastMessage: "Something went wrong. Try again in a minute.",
        });
    }
};

//login
exports.login = async (req, res) => {
    try {
        //extract from body
        const { email, password } = req.body;
        //validation
        if (!email || !password) {
            return res.status(500).json({
                success: false,
                message: "Email or Password field is empty",
                toastMessage: "Enter all the details",
            });
        }
        //matching password if user exist

        const user = await User.findOne({ emailID: email })
            .populate("additionalDetails")
            .populate("portfolio")
            .populate("transactions")
            .populate("watchList")
            .populate("portfolioGraph");

        if (!user) {
            return res.status(400).json({
                success: false,
                message: "User needs to signup first",
                toastMessage: "We couldn't find an account with that email.",
            });
        }

        if (await bcrypt.compare(password, user.password)) {
            //creating payload for creating json web token that could be parsed in the cookie
            const payload = {
                id: user._id,
                email,
            };

            const token = jwt.sign(payload, process.env.JWT_SECRET, {
                expiresIn: "24h",
            });
            user.token = token;
            user.password = undefined;

            const options = {
                expires: new Date(Date.now() + 3 * 24 * 60 * 60), //expires in 3 days
                httpOnly: true,
            };
            //setting up cookie with token = token
            res.cookie("token", token, options).status(200).json({
                success: true,
                user,
                token,
                message: "Login was successfull",
                toastMessage: "Welcome back!",
            });
        } else {
            //password dont match
            return res.status(401).json({
                success: false,
                message: "Incorrect email or password",
                toastMessage: "Entered credentials do not match ",
            });
        }
    } catch (error) {
        console.log("Error occuring during login ", error);
        return res.status(500).json({
            success: false,
            message: "Login failed",
            toastMessage: "Something went wrong. Try again in a minute.",
        });
    }
};

//change password
exports.changePassword = async (req, res) => {
    try {
        //fetching
        const { oldPassword, newPassword } = req.body;
        const user = await User.findById(req.user.id);
        const email = user.emailID;

        //validation
        if (!oldPassword || !newPassword || !email) {
            return res.status(500).json({
                success: false,
                message: "All fields must be filled",
                toastMessage: "Fill all the entries accurately",
            });
        }


        if (await bcrypt.compare(oldPassword, user.password)) {
            const hashedPassword = await bcrypt.hash(newPassword, 10);
            const updatedDetails = await User.findOneAndUpdate(
                { emailID: email },
                {
                    password: hashedPassword,
                },
                { new: true }
            );

            await mailSender(
                email,
                "Password Updation ",
                "Your password was successfully successfully"
            );
        } else {
            return res.status(500).json({
                success: false,
                message: "Old password is wrong ",
                toastMessage: "Previous Password is wrong",
            });
        }
        return res.status(200).json({
            success: true,
            message: "Password was changed successfully",
            toastMessage: "Password changed",
        });
    } catch (error) {
        console.log("Password updation failed", error);
        return res.status(500).json({
            success: false,
            message: "Error during password updation ",
            toastMessage: "Something went wrong. Try again in a minute.",
        });
    }
};
