"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Wheel } from "react-custom-roulette";
import Swal from "sweetalert2";
import { useExcelData } from "../UseExcelData";

interface Recipient {
  name: string;
  loc: string;
}

interface DoorPrize {
  no: number;
  name: string;
  qty: number;
}

export default function HomePage() {
  const { recipients: recipientsData, doorPrizes: doorPrizesData } =
    useExcelData();

  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [doorPrizes, setDoorPrizes] = useState<DoorPrize[]>([]);
  const [prizeIndex, setPrizeIndex] = useState(0);
  const [prizeWinnersCount, setPrizeWinnersCount] = useState<{
    [key: number]: number;
  }>({});
  const [wheelNameSpinning, setWheelNameSpinning] = useState(false);
  const [wheelNameWinnerIndex, setWheelNameWinnerIndex] = useState<
    number | null
  >(null);
  const [winners, setWinners] = useState<
    { name: string; loc: string; prize: string }[]
  >([]);
  const [isPrizeDrawerOpen, setIsPrizeDrawerOpen] = useState(true);
  const [isWinnerDrawerOpen, setIsWinnerDrawerOpen] = useState(true);

  // Inisialisasi recipients
  useEffect(() => {
    if (recipientsData.length > 0) {
      setRecipients(recipientsData);
    }
  }, [recipientsData]);

  // Inisialisasi door prizes dan count pemenang tiap hadiah
  useEffect(() => {
    if (doorPrizesData.length > 0) {
      setDoorPrizes(doorPrizesData);
      const initialCounts: { [key: number]: number } = {};
      doorPrizesData.forEach((_, index) => {
        initialCounts[index] = 0;
      });
      setPrizeWinnersCount(initialCounts);
    }
  }, [doorPrizesData]);

  // Data untuk wheel nama penerima, agar selalu konsisten dengan daftar recipients
  const wheelNameData = useMemo(
    () => recipients.map((r) => ({ option: r.name })),
    [recipients]
  );

  // UseEffect tambahan: periksa apakah hadiah saat ini sudah habis setiap kali count atau daftar hadiah berubah
  useEffect(() => {
    if (doorPrizes.length > 0) {
      const selectedPrize = doorPrizes[prizeIndex];
      const currentCount = prizeWinnersCount[prizeIndex] || 0;
      if (currentCount >= selectedPrize.qty) {
        // Cari hadiah berikutnya yang belum habis
        let nextIndex = prizeIndex;
        let found = false;
        for (let i = 1; i <= doorPrizes.length; i++) {
          nextIndex = (prizeIndex + i) % doorPrizes.length;
          if ((prizeWinnersCount[nextIndex] || 0) < doorPrizes[nextIndex].qty) {
            found = true;
            break;
          }
        }
        if (found) {
          setPrizeIndex(nextIndex);
          Swal.fire(
            `Hadiah "${selectedPrize.name}" sudah habis. Mengganti ke hadiah berikutnya.`
          );
        } else {
          Swal.fire("Semua hadiah sudah habis.");
        }
      }
    }
  }, [prizeWinnersCount, doorPrizes, prizeIndex]);

  const handleSpinName = () => {
    if (recipients.length === 0) {
      Swal.fire("Tidak ada penerima yang tersedia.");
      return;
    }
    // Pastikan hadiah saat ini belum habis sebelum spin dimulai
    const selectedPrize = doorPrizes[prizeIndex];
    const currentCount = prizeWinnersCount[prizeIndex] || 0;
    if (currentCount >= selectedPrize.qty) {
      Swal.fire(
        `Hadiah "${selectedPrize.name}" sudah habis. Silakan pilih hadiah lain.`
      );
      return;
    }
    const randomIndex = Math.floor(Math.random() * recipients.length);
    setWheelNameWinnerIndex(randomIndex);
    setWheelNameSpinning(true);
  };

  const handleAwardPrize = () => {
    if (wheelNameWinnerIndex === null) return;

    const winner = recipients[wheelNameWinnerIndex];
    const selectedPrize = doorPrizes[prizeIndex];
    const currentCount = prizeWinnersCount[prizeIndex] || 0;

    // Redundant check: jika hadiah sudah habis, tidak melakukan award
    if (currentCount >= selectedPrize.qty) {
      Swal.fire(`Hadiah "${selectedPrize.name}" sudah habis.`);
      return;
    }

    const gifPath = "/fw.gif";
    Swal.fire({
      title: `🎉 Selamat!<br/><br/>${winner.name} (${winner.loc})<br/><br/>mendapatkan ${selectedPrize.name}`,
      width: 600,
      padding: "3em",
      confirmButtonText: "OK",
      backdrop: `rgba(0,0,0,0.8) url("${gifPath}") left top`,
    }).then(() => {
      setPrizeWinnersCount((prev) => ({
        ...prev,
        [prizeIndex]: (prev[prizeIndex] || 0) + 1,
      }));
      setWinners((prev) => [
        ...prev,
        { name: winner.name, loc: winner.loc, prize: selectedPrize.name },
      ]);
      setRecipients((prev) => prev.filter((r) => r.name !== winner.name));
    });

    setWheelNameWinnerIndex(null);
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white relative overflow-y-scroll">
      {isPrizeDrawerOpen ? (
        <div className="fixed top-0 left-0 w-64 h-full p-4 bg-gray-800 overflow-y-auto z-10">
          <h2 className="text-2xl font-bold mb-3">Daftar Hadiah</h2>
          <div className="flex flex-col gap-2">
            {doorPrizes.map((prize, index) => (
              <button
                key={index}
                onClick={() => {
                  // Hanya izinkan memilih hadiah jika belum habis
                  if ((prizeWinnersCount[index] || 0) < prize.qty) {
                    setPrizeIndex(index);
                  }
                }}
                disabled={(prizeWinnersCount[index] || 0) >= prize.qty}
                className={`px-4 py-2 w-full rounded-md border transition-colors ${
                  (prizeWinnersCount[index] || 0) >= prize.qty
                    ? "bg-gray-600 cursor-not-allowed"
                    : prizeIndex === index
                    ? "bg-blue-600 border-yellow-500"
                    : "bg-blue-800 hover:bg-blue-700"
                }`}
              >
                {prize.name} ({prizeWinnersCount[index] || 0}/{prize.qty})
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="fixed top-0 left-0">
          <button
            className="mt-4 px-2 py-1 bg-blue-500 rounded"
            onClick={() => setIsPrizeDrawerOpen(true)}
          >
            Daftar Hadiah
          </button>
        </div>
      )}

      <div className="h-screen flex flex-col items-center justify-center">
        <div className="mb-4 text-xl">Jumlah Peserta: {recipients.length}</div>
        {wheelNameData.length > 0 ? (
          <button onClick={handleSpinName} className="focus:outline-none">
            <Wheel
              mustStartSpinning={wheelNameSpinning}
              prizeNumber={wheelNameWinnerIndex ?? 0}
              data={wheelNameData}
              backgroundColors={["#1F2937", "#374151"]}
              textColors={["#F9FAFB"]}
              fontSize={20}
              outerBorderColor={"#4B5563"}
              outerBorderWidth={4}
              innerRadius={20}
              onStopSpinning={() => {
                setWheelNameSpinning(false);
                handleAwardPrize();
              }}
            />
          </button>
        ) : (
          <p>Tidak ada penerima yang tersedia</p>
        )}
      </div>

      {isWinnerDrawerOpen && (
        <div className="fixed top-0 right-0 w-64 h-full p-4 bg-gray-800 overflow-y-auto z-10">
          <h2 className="text-2xl font-bold mb-3">Daftar Pemenang</h2>
          {winners.length > 0 ? (
            <ul className="space-y-2">
              {winners.map((winner, idx) => (
                <li key={idx} className="border-b border-gray-700 pb-2">
                  <div>
                    {winner.name}{" "}
                    <span className="text-sm text-gray-400">
                      ({winner.loc})
                    </span>
                  </div>
                  <div className="text-sm text-gray-400">{winner.prize}</div>
                </li>
              ))}
            </ul>
          ) : (
            <p>Tidak ada pemenang</p>
          )}
        </div>
      )}
    </div>
  );
}
