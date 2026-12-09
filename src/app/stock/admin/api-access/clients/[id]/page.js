"use client";
import { useParams } from "next/navigation";
import ApiClientDetail from "@/modules/apiAccess/ApiClientDetail";
import RequireAdmin from "@/modules/accessControl/RequireAdmin";

export default function Page() {
  const { id } = useParams();
  return (
    <RequireAdmin>
      <ApiClientDetail clientId={id} />
    </RequireAdmin>
  );
}
