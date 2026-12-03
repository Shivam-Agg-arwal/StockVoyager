import React from "react";
import { useNavigate } from "react-router-dom";
import { FiCheck } from "react-icons/fi";
import { Button } from "../ui";
import { AuthLayout } from "./AuthKit";

export default function ResetSuccess() {
    const navigate = useNavigate();
    return (
        <AuthLayout title="Password reset" subtitle="All done. Log in with your new password.">
            <div className="flex flex-col gap-5">
                <div className="w-14 h-14 rounded-2xl bg-upsoft text-up grid place-items-center text-2xl"><FiCheck /></div>
                <Button size="lg" className="w-full" onClick={() => navigate("/login")}>Go to login</Button>
            </div>
        </AuthLayout>
    );
}
