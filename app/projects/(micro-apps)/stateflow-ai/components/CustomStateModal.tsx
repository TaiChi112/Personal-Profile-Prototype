"use client";

import type React from "react";
import { useEffect, useMemo, useState } from "react";
import { Button, DialogModal } from "@/app/components/primitives";
import { composeGraph, useStateFlowStore } from "../store/useStateFlowStore";

interface CustomStateModalProps {
  open: boolean;
  onClose: () => void;
}

export function CustomStateModal({ open, onClose }: CustomStateModalProps) {
  const state = useStateFlowStore();
  const { nodes } = useMemo(
    () => composeGraph(state),
    [
      state.presetId,
      state.activeAddons,
      state.baseNodes,
      state.baseEdges,
      state.customNodes,
      state.customEdges,
    ],
  );

  const [name, setName] = useState("Supervisor_Approval");
  const [fromId, setFromId] = useState(nodes[0]?.id || "");
  const [toId, setToId] = useState(
    nodes[2]?.id || nodes[1]?.id || nodes[0]?.id || "",
  );
  const [hasLoop, setHasLoop] = useState(true);

  useEffect(() => {
    if (open && nodes.length > 0) {
      setFromId(nodes[0].id);
      setToId(nodes[Math.min(2, nodes.length - 1)].id);
    }
  }, [open, nodes]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    state.addCustomState({ name, fromId, toId, hasLoop });
    onClose();
  };

  return (
    <DialogModal
      open={open}
      onClose={onClose}
      titleId="custom-state-modal-title"
      title="เพิ่ม Custom State เข้าสู่ Workflow"
      subtitle="กำหนด State ใหม่เข้าสู่สถาปัตยกรรม แล้วคำนวณความซับซ้อนและงบประมาณเชิงวิศวกรรม"
      closeLabel="Close Custom State Dialog"
      closeTestId="close-custom-state-modal-btn"
      dialogTestId="custom-state-modal"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label
            htmlFor="custom-state-name"
            className="text-xs text-slate-300 block mb-1"
          >
            ชื่อ State ใหม่ (เช่น รออนุมัติวงเงินพิเศษ)
          </label>
          <input
            id="custom-state-name"
            type="text"
            aria-label="ชื่อ State ใหม่"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="custom-state-from"
              className="text-xs text-slate-300 block mb-1"
            >
              รับข้อมูลจาก State (From)
            </label>
            <select
              id="custom-state-from"
              aria-label="รับข้อมูลจาก State"
              value={fromId}
              onChange={(e) => setFromId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white"
            >
              {nodes.map((n) => (
                <option key={`from-${n.id}`} value={n.id}>
                  {n.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="custom-state-to"
              className="text-xs text-slate-300 block mb-1"
            >
              เมื่อผ่าน ส่งต่อไปที่ (To)
            </label>
            <select
              id="custom-state-to"
              aria-label="เมื่อผ่าน ส่งต่อไปที่"
              value={toId}
              onChange={(e) => setToId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white"
            >
              {nodes.map((n) => (
                <option key={`to-${n.id}`} value={n.id}>
                  {n.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex items-center gap-2 pt-1 cursor-pointer">
          <input
            type="checkbox"
            aria-label="มีโอกาสติดลูปที่เดิม (Retry Condition) และเด้งกลับจุดเริ่มต้น"
            checked={hasLoop}
            onChange={(e) => setHasLoop(e.target.checked)}
            className="accent-indigo-500"
          />
          <span className="text-xs text-slate-300">
            มีโอกาสติดลูปที่เดิม (Retry Condition) และเด้งกลับจุดเริ่มต้น
          </span>
        </label>

        <div className="mt-5 flex justify-end gap-2 pt-2">
          <Button variant="secondary" size="md" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            className="shadow-lg shadow-indigo-600/30"
          >
            แทรก State &amp; คำนวณราคา
          </Button>
        </div>
      </form>
    </DialogModal>
  );
}
