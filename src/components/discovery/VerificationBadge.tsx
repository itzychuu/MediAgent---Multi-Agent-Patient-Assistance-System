import React from "react";
import { Badge } from "@/components/ui/Badge";
import {
  AffiliationStatus,
  ProviderVerificationStatus,
} from "@/types/discovery";

export function VerificationBadge({
  status,
}: {
  status: ProviderVerificationStatus;
}) {
  if (status === "verified") {
    return (
      <Badge variant="emerald" size="sm">
        Verified
      </Badge>
    );
  }
  if (status === "rejected") {
    return (
      <Badge variant="rose" size="sm">
        Rejected
      </Badge>
    );
  }
  return (
    <Badge variant="amber" size="sm">
      Pending Verification
    </Badge>
  );
}

export function AffiliationBadge({ status }: { status: AffiliationStatus }) {
  if (status === "active") {
    return (
      <Badge variant="emerald" size="sm">
        Active Affiliation
      </Badge>
    );
  }
  if (status === "pending") {
    return (
      <Badge variant="amber" size="sm">
        Pending Affiliation
      </Badge>
    );
  }
  if (status === "rejected") {
    return (
      <Badge variant="rose" size="sm">
        Rejected
      </Badge>
    );
  }
  return (
    <Badge variant="slate" size="sm">
      Inactive
    </Badge>
  );
}
