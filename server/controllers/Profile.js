//controllers to update teh display picture
const User = require("../models/User");
const Profile = require("../models/Profile");
const { uploadImageToCloudinary } = require("../utils/ImageUploader");

exports.updateDisplayPicture = async (req, res) => {
    try {
        const displayPicture = req.files.displayPicture;
        const userId = req.user.id;

        const image = await uploadImageToCloudinary(
            displayPicture,
            process.env.FOLDER_NAME,
            1000,
            1000
        );

        await User.findByIdAndUpdate(
            { _id: userId },
            { image: image.secure_url }
        );

        const updatedUser = await User.findById(userId)
            .populate("additionalDetails")
            .populate("portfolio")
            .populate("transactions")
            .populate("watchList")
            .populate("portfolioGraph");


        return res.status(200).json({
            success: true,
            message: `Image Updated successfully`,
            data: updatedUser,
            toastMessage:"Photo updated",
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
            toastMessage:"Something went wrong. Try again in a minute.",
        });
    }
};

//controller to update the details

exports.updateProfile = async (req, res) => {
    try {
        //get data from body
        const { firstName, lastName, gender, phoneNumber, about } = req.body;
        const userID = req.user.id;

        if (!userID) {
            return res.status(500).json({
                success: false,
                message: "User id field could not be fetched",
                toastMessage:"Something went wrong. Log in again and retry.",
            });
        }

        //get profile id

        const userDetails = await User.findById(userID);
        if (!userDetails) {
            return res.status(500).json({
                success: false,
                message: "User not found",
                toastMessage:"Something went wrong. Try again in a minute.",
            });
        }
        const profileDetails = await Profile.findById(
            userDetails.additionalDetails
        );

        // allow clearing fields: an empty value removes it
        if (gender !== undefined) profileDetails.gender = gender || undefined;
        if (phoneNumber !== undefined) profileDetails.phoneNumber = phoneNumber ? Number(String(phoneNumber).replace(/\D/g, "")) : undefined;
        if (about !== undefined) profileDetails.about = about;
        await profileDetails.save();

        if (firstName) {
            userDetails.firstName = firstName;
        }
        if (lastName) {
            userDetails.lastName = lastName;
        }

        await userDetails.save();

        const updatedUser = await User.findById(userID)
            .populate("additionalDetails")
            .populate("portfolio")
            .populate("transactions")
            .populate("watchList")
            .populate("portfolioGraph");

        return res.status(200).json({
            success: true,
            message: "Profile updated successfully",
            toastMessage:"Profile saved",
            data: updatedUser,
        });
    } catch (error) {
        console.log("profile updattion failed", error);
        return res.status(500).json({
            success: false,
            message: "Profile updated failed",
            toastMessage:"Something went wrong. Try again in a minute.",
        });
    }
};
