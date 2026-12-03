import React, { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import axios from "axios";
import { useSelector } from "react-redux";
import { authenticationEndpoints } from "../../api/api";
import { Button } from "../ui";
import { AuthLayout, Field, PasswordField, Divider, DemoButton, GoogleButton, useFinishLogin, apiError } from "./AuthKit";

export const Login = () => {
    const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm();
    const navigate = useNavigate();
    const finish = useFinishLogin();
    const { user } = useSelector((s) => s.profile);
    useEffect(() => { if (user) navigate("/dashboard/profile"); }, []); // eslint-disable-line

    const onSubmit = async (data) => {
        try {
            const fd = new FormData();
            fd.append("email", data.email.trim());
            fd.append("password", data.password);
            const res = await axios.post(authenticationEndpoints.LOGIN_API, fd);
            if (res.data.success) finish(res.data);
        } catch (e) {
            apiError(e, "Couldn't log in. Check your connection and try again.");
        }
    };

    return (
        <AuthLayout title="Welcome back" subtitle="Log in to your practice account."
            footer={<>New to StockVoyager? <Link to="/signup" className="text-accent font-medium hover:underline">Create an account</Link></>}>
            <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
                <Field id="login-email" label="Email" type="email" autoComplete="email" placeholder="you@example.com"
                    error={errors.email?.message}
                    {...register("email", { required: "Enter your email", pattern: { value: /^\S+@\S+\.\S+$/, message: "That doesn't look like an email address" } })} />
                <PasswordField id="login-password" label="Password" autoComplete="current-password" placeholder="Your password"
                    error={errors.password?.message}
                    right={<Link to="/forgotpassword" className="text-xs text-accent font-medium hover:underline">Forgot password?</Link>}
                    {...register("password", { required: "Enter your password" })} />
                <Button type="submit" size="lg" className="w-full mt-2" disabled={isSubmitting}>{isSubmitting ? "Logging in…" : "Log in"}</Button>
            </form>
            <Divider />
            <div className="flex flex-col gap-2.5">
                <GoogleButton />
                <DemoButton />
            </div>
        </AuthLayout>
    );
};

export default Login;
