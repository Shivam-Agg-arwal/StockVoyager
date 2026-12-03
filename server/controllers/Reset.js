const { emailTemplate } = require("../utils/emailTemplate");
const User = require("../models/User");
const { mailSender } = require("../utils/MailSender");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");

//reset token
exports.resetPasswordToken = async (req, res) => {
    try {
        //extract email fromm body

        const { email } = req.body;

        //check if user exists or not
        // console.log("here is error")

        const generic = { success: true, message: "If the email is registered, a reset link was sent", toastMessage: "If that email has an account, a reset link is on its way. It works for 5 minutes." };
        if (typeof email !== "string" || !email.trim()) return res.status(400).json({ success: false, toastMessage: "Enter your email" });
        const user = await User.findOne({ emailID: email.trim() });
        // same reply either way, so nobody can use this page to check who has an account
        if (!user) return res.status(200).json(generic);

        //generate token
        const token = crypto.randomUUID();
        const updatedUser = await User.findOneAndUpdate(
            { emailID: email },
            {
                token: token,
                expirationTime: Date.now() + 5 * 60 * 1000,
            },
            { new: true }
        );

        //generate url
        const url = `${process.env.FRONTEND_URL || "http://localhost:3000"}/update-password/${token}`;

        //send mail
        await mailSender(
            email,
            "Reset your StockVoyager password",
            emailTemplate("Reset your password", `<p>Someone (hopefully you) asked to reset your StockVoyager password. This link works for 5 minutes.</p><p style="margin:24px 0"><a href="${url}" style="background:#006BED;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">Choose a new password</a></p><p style="color:#5d6b82;font-size:13px">If you didn't ask for this, you can ignore this email.</p>`)
        );

        return res.status(200).json(generic);
    } catch (error) {
        console.log(
            "Error occured during token generation for reset password",
            error
        );
        return res.status(error.code === "MAIL_FAILED" ? 502 : 500).json({
            success: false,
            message: "Reset email not sent",
            toastMessage: error.code === "MAIL_FAILED" ? "We couldn't send the reset email right now. Try again in a minute." : "Something went wrong. Try again in a minute.",
        });
    }
};

exports.resetPassword = async (req, res) => {
    try {
        //fetchign the data from body : token ko url s body m front -end dalega
        const { password, confirmPassword, token } = req.body;
        if (typeof token !== "string" || token.length < 32) {
            return res.status(400).json({ success: false, message: "Invalid reset link", toastMessage: "This reset link isn't valid. Ask for a new one." });
        }
        if (typeof password !== "string" || password.length < 8) {
            return res.status(400).json({ success: false, message: "Password too short", toastMessage: "Use at least 8 characters for your password." });
        }

        if (password !== confirmPassword) {
            return res.status(500).json({
                success: false,
                message: "Confirm Password do not match the entered Password",
                toastMessage:
                    "Confirm Password does not matches the New Password",
            });
        }

        const user = await User.findOne({ token });

        if (!user) {
            return res.status(500).json({
                success: false,
                message: "User dont exist",
                toastMessage: "This reset page has been expired .",
            });
        }
        if (user.expirationTime < Date.now()) {
            return res.status(500).json({
                success: false,
                message:
                    "This Url link has been expired and now you cant update your password by this",
                toastMessage: "This reset page has been expired .",
            });
        }
        const hashedPassword = await bcrypt.hash(password, 10);
        const updatedUser = await User.findOneAndUpdate(
            { token },
            {
                password: hashedPassword,
                token: null,
                expirationTime: null,
            },
            { new: true }
        );

        return res.status(200).json({
            success: true,
            message: "Password was updated Successfully",
            toastMessage: "Password reset. Log in with your new password.",
        });
    } catch (error) {
        console.log("Error occured during password updation ", error);
        return res.status(500).json({
            success: false,
            message: "Error occured while updating the password",
            toastMessage: "Something went wrong. Try again in a minute.",
        });
    }
};
