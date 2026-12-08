import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BRANCH_LIST } from "@/lib/branches";
import CowInventory from "@/pages/branch/CowInventory";
import CowCombosManager from "@/components/admin/CowCombosManager";
import { formatCurrency } from "@/lib/plans";
import { ShoppingCart, CheckCircle2, XCircle } from "lucide-react";
import { notifyMemberWhatsApp } from "@/lib/whatsappNotify";

const ORDER_STATUS_COLORS = {
  pending: "bg-yellow-100 text-yellow-700",
  confirmed: "bg-blue-100 text-blue-700",
  ready_for_collection: "bg-purple-100 text-purple-700",
  collected: "bg-green-100 text-green-700",
  cancelled: "bg-red-100 text-red-700",
};

function CowOrders() {
  const queryClient = useQueryClient();
  const { data: orders = [] } = useQuery({
    queryKey: ["cow-orders"],
    queryFn: () => db.entities.CowOrder.list("-created_date"),
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }) => db.entities.CowOrder.update(id, { status }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["cow-orders"] });
      if (variables.status !== "ready_for_collection") return;
      const order = orders.find((o) => o.id === variables.id);
      if (!order?.member_profile_id) return;
      notifyMemberWhatsApp(
        order.member_profile_id,
        "order_ready",
        { item_name: order.item_name || "", branch: order.branch || "" },
        `order:${order.id}:ready`,
      );
    },
  });

  if (orders.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground border border-dashed rounded-xl">
        <ShoppingCart className="w-10 h-10 mx-auto mb-2 opacity-30" />
        <p className="text-sm">No orders yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {orders.map((order) => (
        <Card key={order.id}>
          <CardContent className="p-4">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm truncate">{order.item_name}</p>
                <p className="text-xs text-muted-foreground">{order.member_name} · {order.member_phone}</p>
                {order.branch && <p className="text-xs text-muted-foreground capitalize mt-0.5">{order.branch} branch</p>}
                {order.notes && <p className="text-xs mt-1 italic text-muted-foreground">"{order.notes}"</p>}
              </div>
              <div className="text-right shrink-0">
                <p className="font-bold text-primary">{formatCurrency(order.amount)}</p>
                <Badge className={`text-xs mt-1 ${ORDER_STATUS_COLORS[order.status]}`} variant="secondary">
                  {order.status?.replace(/_/g, " ")}
                </Badge>
              </div>
            </div>
            {order.status === "pending" && (
              <div className="flex gap-2 mt-3">
                <Button size="sm" className="flex-1 h-7 text-xs gap-1" onClick={() => updateStatus.mutate({ id: order.id, status: "confirmed" })}>
                  <CheckCircle2 className="w-3 h-3" /> Confirm
                </Button>
                <Button size="sm" variant="outline" className="flex-1 h-7 text-xs gap-1 text-destructive" onClick={() => updateStatus.mutate({ id: order.id, status: "cancelled" })}>
                  <XCircle className="w-3 h-3" /> Cancel
                </Button>
              </div>
            )}
            {order.status === "confirmed" && (
              <Button size="sm" className="w-full mt-2 h-7 text-xs" variant="outline" onClick={() => updateStatus.mutate({ id: order.id, status: "ready_for_collection" })}>
                Mark Ready for Collection
              </Button>
            )}
            {order.status === "ready_for_collection" && (
              <Button size="sm" className="w-full mt-2 h-7 text-xs" onClick={() => updateStatus.mutate({ id: order.id, status: "collected" })}>
                Mark as Collected
              </Button>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export default function AdminInventory() {
  const [branch, setBranch] = useState("all");
  const { data: orders = [] } = useQuery({
    queryKey: ["cow-orders"],
    queryFn: () => db.entities.CowOrder.list("-created_date"),
  });
  const pendingCount = orders.filter((o) => o.status === "pending").length;

  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex items-center gap-4 flex-wrap">
        <h1 className="text-xl font-bold flex-1">Cattle Inventory</h1>
        <div className="w-48">
          <Select value={branch} onValueChange={setBranch}>
            <SelectTrigger><SelectValue placeholder="All Branches" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Branches</SelectItem>
              {BRANCH_LIST.map((b) => (
                <SelectItem key={b.id} value={b.id}>{b.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <Tabs defaultValue="inventory">
        <TabsList className="w-full">
          <TabsTrigger value="inventory" className="flex-1">Inventory</TabsTrigger>
          <TabsTrigger value="combos" className="flex-1">Combo Deals</TabsTrigger>
          <TabsTrigger value="orders" className="flex-1 gap-1.5">
            Orders {pendingCount > 0 && <Badge className="bg-red-500 text-white text-xs px-1.5 py-0 h-4">{pendingCount}</Badge>}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="inventory" className="mt-4">
          <CowInventory branch={branch === "all" ? null : branch} />
        </TabsContent>
        <TabsContent value="combos" className="mt-4">
          <CowCombosManager />
        </TabsContent>
        <TabsContent value="orders" className="mt-4">
          <CowOrders />
        </TabsContent>
      </Tabs>
    </div>
  );
}