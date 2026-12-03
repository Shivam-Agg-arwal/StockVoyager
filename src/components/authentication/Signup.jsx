import React, { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import axios from "axios";
import toast from "react-hot-toast";
import { useDispatch, useSelector } from "react-redux";
import { authenticationEndpoints } from "../../api/api";
import { setSignupData } from "../slices/authSlice";
import { Button } from "../ui";
import { AuthLayout, Field, PasswordField, StrengthMeter, Divider, DemoButton, GoogleButton, apiError } from "./AuthKit";

function Signup() {
    const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm();
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const { user } = useSelector((s) => s.profile);
    useEffect(() => { if (user) navigate("/dashboard/profile"); }, []); // eslint-disable-line
    const password = watch("password", "");

    const onSubmit = async (data) => {
        try {
            const fd = new FormData();
            fd.append("email", data.email.trim());
            const res = await axios.post(authenticationEndpoints.SENDOTP_API, fd);
            if (res.data.success) {
                toast.success(`We sent a 6-digit code to ${data.email.trim()}`);
                dispatch(setSignupData({ ...data, email: data.email.trim() }));
                navigate("/verifyotp");
            }
        } catch (e) {
            apiError(e, "Couldn't send the code. Check your connection and try again.");
        }
    };

    return (
        <AuthLayout title="Create your account" subtitle="Start with ₹10 lakh of virtual money."
            footer={<>Already have an account? <Link to="/login" className="text-accent font-medium hover:underline">Log in</Link></>}>
            <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
                <div className="grid grid-cols-2 gap-3">
                    <Field id="su-first" label="First name" autoComplete="given-name" placeholder="Priya" error={errors.firstName?.message}
                        {...register("firstName", { required: "Required" })} />
                    <Field id="su-last" label="Last name" autoComplete="family-name" placeholder="Sharma" error={errors.lastName?.message}
                        {...register("lastName", { required: "Required" })} />
                </div>
                <Field id="su-email" label="Email" type="email" autoComplete="email" placeholder="you@example.com" error={errors.email?.message}
                    {...register("email", { required: "Enter your email", pattern: { value: /^\S+@\S+\.\S+$/, message: "That doesn't look like an email address" } })} />
                <div>
                    <PasswordField id="su-password" label="Password" autoComplete="new-password" placeholder="At least 8 characters" error={errors.password?.message}
                        {...register("password", { required: "Choose a password", minLength: { value: 8, message: "Use at least 8 characters" } })} />
                    <StrengthMeter password={password} />
                </div>
                <PasswordField id="su-confirm" label="Confirm password" autoComplete="new-password" placeholder="Type it again" error={errors.confirmPassword?.message}
                    {...register("confirmPassword", { required: "Confirm your password", validate: (v) => v === password || "Passwords don't match" })} />
                <Button type="submit" size="lg" className="w-full mt-2" disabled={isSubmitting}>{isSubmitting ? "Sending code…" : "Create account"}</Button>
                <p className="text-xs text-muted text-center">We'll email you a 6-digit code to confirm it's you.</p>
            </form>
            <Divider />
            <div className="flex flex-col gap-2.5">
                <GoogleButton />
                <DemoButton />
            </div>
        </AuthLayout>
    );
}

export default Signup;
