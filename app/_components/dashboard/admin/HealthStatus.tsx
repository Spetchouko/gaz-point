"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function HealthStatus() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Santé du système</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="relative flex h-1.5 w-1.5 rounded-full">
            <span className="absolute inline-flex h-full w-full rounded-full bg-green-500 animate-pulse" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-green-500" />
          </span>
          <span>Opérationnel</span>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="relative flex h-1.5 w-1.5 rounded-full">
            <span className="absolute inline-flex h-full w-full rounded-full bg-green-500 animate-pulse" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-green-500" />
          </span>
          <span>API en ligne</span>
        </div>
      </CardContent>
    </Card>
  );
}
