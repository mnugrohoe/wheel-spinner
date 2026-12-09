"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Wheel } from "react-custom-roulette";
import Swal from "sweetalert2";
import { useExcelData } from "../UseExcelData";

interface Recipient {
  name: string;
  loc: string;
}

export default function TwoWheelPage() {
  const { recipients: recipientsData } = useExcelData();

  const [recipients, setRecipients] = useState<Recipient[]>([]);
  // Lokasi terpilih dari Wheel 1
  const [selectedLoc, setSelectedLoc] = useState<string | null>(null);

  // State untuk wheel lokasi
  const [locWheelSpin, setLocWheelSpin] = useState(false);
  const [locWheelWinnerIndex, setLocWheelWinnerIndex] = useState<number | null>(
    null
  );

  // State untuk wheel nama
  const [nameWheelSpin, setNameWheelSpin] = useState(false);
  const [nameWheelWinnerIndex, setNameWheelWinnerIndex] = useState<
    number | null
  >(null);

  // Inisialisasi recipients
  useEffect(() => {
    if (recipientsData.length > 0) {
      setRecipients(recipientsData);
    }
  }, [recipientsData]);

  // Data untuk Wheel 1 (Lokasi): buat daftar lokasi unik dari penerima
  const locationOptions = useMemo(() => {
    const uniqueLocs = Array.from(new Set(recipients.map((r) => r.loc)));
    return uniqueLocs.map((loc) => ({ option: loc }));
  }, [recipients]);

  // Data untuk Wheel 2 (Nama): filter penerima berdasarkan lokasi terpilih
  const nameOptions = useMemo(() => {
    if (!selectedLoc) return [];
    return recipients
      .filter((r) => r.loc === selectedLoc)
      .map((r) => ({ option: r.name }));
  }, [recipients, selectedLoc]);

  // Fungsi untuk memulai spin pada Wheel 1 (Lokasi)
  const handleSpinLoc = () => {
    if (locationOptions.length === 0) {
      Swal.fire("Tidak ada lokasi yang tersedia.");
      return;
    }
    const randomIndex = Math.floor(Math.random() * locationOptions.length);
    setLocWheelWinnerIndex(randomIndex);
    setLocWheelSpin(true);
  };

  // Fungsi untuk memicu spin pada Wheel 2 (Nama)
  const triggerNameWheelSpin = () => {
    if (nameOptions.length === 0) {
      Swal.fire("Tidak ada penerima di lokasi ini.");
      return;
    }
    const randomIndex = Math.floor(Math.random() * nameOptions.length);
    setNameWheelWinnerIndex(randomIndex);
    setNameWheelSpin(true);
  };

  // Fungsi yang dijalankan setelah Wheel 2 selesai, untuk menampilkan pemenang
  const handleAwardWinner = () => {
    if (nameWheelWinnerIndex === null) return;
    const filteredRecipients = recipients.filter((r) => r.loc === selectedLoc);
    const winner = filteredRecipients[nameWheelWinnerIndex];
    Swal.fire({
      title: `🎉 Selamat!<br/><br/>${winner.name}<br/><br/>dari ${winner.loc} terpilih sebagai pemenang!`,
      width: 600,
      padding: "3em",
      confirmButtonText: "OK",
    });
    // Opsional: hapus pemenang dari daftar penerima jika tidak ingin menang berkali-kali
    setRecipients((prev) => prev.filter((r) => r.name !== winner.name));
    // Reset state untuk memulai ulang
    setSelectedLoc(null);
    setLocWheelWinnerIndex(null);
    setNameWheelWinnerIndex(null);
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white flex flex-col items-center justify-center p-4">
      <h1 className="text-3xl font-bold mb-6">Spin Lokasi & Nama</h1>

      {/* Jika belum ada lokasi yang dipilih, tampilkan Wheel 1 */}
      {selectedLoc === null ? (
        <>
          <p className="mb-4">Spin Lokasi</p>
          {locationOptions.length > 0 ? (
            <button onClick={handleSpinLoc} className="focus:outline-none">
              <Wheel
                mustStartSpinning={locWheelSpin}
                prizeNumber={locWheelWinnerIndex ?? 0}
                data={locationOptions}
                backgroundColors={["#1F2937", "#374151"]}
                textColors={["#F9FAFB"]}
                fontSize={16}
                outerBorderColor={"#4B5563"}
                outerBorderWidth={4}
                innerRadius={20}
                onStopSpinning={() => {
                  setLocWheelSpin(false);
                  if (locWheelWinnerIndex !== null) {
                    const chosenLoc =
                      locationOptions[locWheelWinnerIndex].option;
                    setSelectedLoc(chosenLoc);
                    // Berikan delay singkat sebelum memicu spin Wheel 2
                    setTimeout(triggerNameWheelSpin, 500);
                  }
                }}
              />
            </button>
          ) : (
            <p>Tidak ada lokasi yang tersedia</p>
          )}
        </>
      ) : (
        // Jika lokasi sudah dipilih, tampilkan Wheel 2 (Nama)
        <>
          <p className="mb-4">Spin Nama di {selectedLoc}</p>
          {nameOptions.length > 0 ? (
            <button className="focus:outline-none">
              <Wheel
                mustStartSpinning={nameWheelSpin}
                prizeNumber={nameWheelWinnerIndex ?? 0}
                data={nameOptions}
                backgroundColors={["#1F2937", "#374151"]}
                textColors={["#F9FAFB"]}
                fontSize={16}
                outerBorderColor={"#4B5563"}
                outerBorderWidth={4}
                innerRadius={20}
                onStopSpinning={() => {
                  setNameWheelSpin(false);
                  handleAwardWinner();
                }}
              />
            </button>
          ) : (
            <p>Tidak ada penerima di lokasi {selectedLoc}</p>
          )}
        </>
      )}
    </div>
  );
}
