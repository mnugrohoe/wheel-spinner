"use client";
import { useState, useRef } from "react";
import { useExcelData } from "../UseExcelData";

export default function Slot() {
  const { recipients: recipientsData } = useExcelData();
  const [isSpinning, setIsSpinning] = useState(false);
  const [winners, setWinners] = useState<
    {
      name: string;
      loc: string;
      prize: string;
    }[]
  >([]);
  const containerRef = useRef<HTMLDivElement>(null);
  // Asumsi tinggi tiap item = 80px (misal: kelas h-20 pada Tailwind)
  const itemHeight = 80;

  // Hanya tampilkan peserta yang belum menang
  const currentRecipients = recipientsData.filter(
    (r) => !winners.some((w) => w.name === r.name)
  );

  const spin = () => {
    if (isSpinning || currentRecipients.length === 0) return;
    setIsSpinning(true);

    // Pilih pemenang secara acak (setiap nama memiliki peluang yang sama)
    const targetIndex = Math.floor(Math.random() * currentRecipients.length);

    // Total langkah yang harus ditempuh: putaran penuh + target index
    const finalTarget = currentRecipients.length + targetIndex;

    if (containerRef.current) {
      // Terapkan transition dengan durasi 5 detik dan easing natural (ease-out)
      containerRef.current.style.transition =
        "transform 5s cubic-bezier(0.33, 1, 0.68, 1)";
      containerRef.current.style.transform = `translateY(-${
        finalTarget * itemHeight
      }px)`;

      // Setelah transition selesai, reset posisi agar efek looping tetap mulus
      const handleTransitionEnd = () => {
        if (containerRef.current) {
          containerRef.current.removeEventListener(
            "transitionend",
            handleTransitionEnd
          );
          // Hapus transition sementara agar reset posisi tidak terlihat
          containerRef.current.style.transition = "none";
          // Reset posisi: ambil sisa bagi total langkah dengan jumlah peserta
          const newSpinCount = finalTarget % recipientsData.length;
          containerRef.current.style.transform = `translateY(-${
            newSpinCount * itemHeight
          }px)`;

          // Setel pemenang terakhir
          setWinners((prev) => [
            {
              name: currentRecipients[newSpinCount].name,
              loc: currentRecipients[newSpinCount].loc,
              prize: "prize",
            },
            ...prev,
          ]);
        }
        setIsSpinning(false);
      };

      containerRef.current.addEventListener(
        "transitionend",
        handleTransitionEnd
      );
    }
  };

  // Gandakan data agar efek looping (continuous scroll) tetap mulus
  const displayData = [...currentRecipients, ...currentRecipients];

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gray-100 text-black">
      {/* Container slot dengan overflow-hidden */}
      <div className="w-64 h-20 overflow-hidden border-2 border-gray-300 rounded relative">
        <div
          ref={containerRef}
          className="transition-transform duration-300"
          style={{ transform: "translateY(0)" }}
        >
          {displayData.map((data, index) => (
            <div key={index} className="h-20 flex items-center justify-center">
              <span className="text-2xl font-bold">{data.name}</span>
            </div>
          ))}
        </div>
      </div>
      {/* Tombol Spin */}
      <button
        onClick={spin}
        className="mt-6 px-4 py-2 bg-blue-500 text-white rounded disabled:opacity-50"
        disabled={isSpinning}
      >
        {isSpinning ? "Spinning..." : "Spin"}
      </button>
      {/* <div>
        <pre>
          <code>{JSON.stringify(winners, null, 2)}</code>
        </pre>
      </div> */}
      <p>{winners.length}</p>
    </div>
  );
}
