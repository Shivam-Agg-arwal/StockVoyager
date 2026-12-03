import React from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { authenticationEndpoints } from "../../api/api";
import { Button } from "../ui";
import { AuthLayout, PasswordField, StrengthMeter, apiError } from "./AuthKit";

export default function UpdatePassword() {
    const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm();
    const { token } = useParams();
    const navigate = useNavigate();
    const password = watch("password", "");

    const onSubmit = async (data) => {
        try {
            const fd = new FormData();
            fd.append("token", token);
            fd.append("password", data.password);
            fd.append("confirmPassword", data.confirmPassword);
            const res = await axios.post(authenticationEndpoints.RESETPASSWORD_API, fd);
            if (res.data.success) { toast.success("Password updated"); navigate("/resetsuccess"); }
        } catch (e) { apiError(e, "Couldn't update the password. The link may have expired; request a new one."); }
    };

    return (
        <AuthLayout title="Set a new password" subtitle="Choose something you haven't used here before.">
            <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
                <div>
                    <PasswordField id="up-password" label="New password" autoComplete="new-password" error={errors.password?.message}
                        {...register("password", { required: "Choose a password", minLength: { value: 8, message: "Use at least 8 characters" } })} />
                    <StrengthMeter password={password} />
                </div>
                <PasswordField id="up-confirm" label="Confirm new password" autoComplete="new-password" error={errors.confirmPassword?.message}
                    {...register("confirmPassword", { required: "Confirm your password", validate: (v) => v === password || "Passwords don't match" })} />
                <Button type="submit" size="lg" className="w-full mt-2" disabled={isSubmitting}>{isSubmitting ? "Updating…" : "Update password"}</Button>
            </form>
        </AuthLayout>
    );
}
