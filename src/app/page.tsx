"use client";

import React, { useState, useEffect } from "react";
import { Wheel } from "react-custom-roulette";
import Swal from "sweetalert2";
import { useExcelData } from "./UseExcelData";

interface Recipient {
  label: string; // nama penerima
  loc: string; // lokasi penerima
}

interface DoorPrize {
  no: number;
  name: string;
}

export default function HomePage() {
  const { recipients: recipientsData, doorPrizes: doorPrizesData } =
    useExcelData();

  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [doorPrizes, setDoorPrizes] = useState<DoorPrize[]>([]);
  const [locations, setLocations] = useState<string[]>([]);

  const [selectedLoc, setSelectedLoc] = useState<string | null>(null);
  const [prizeIndex, setPrizeIndex] = useState(0);
  const [selectedPrizeIndex, setSelectedPrizeIndex] = useState<number[]>([]);

  const [wheel1MustSpin, setWheel1MustSpin] = useState(false);
  const [wheel1WinnerIndex, setWheel1WinnerIndex] = useState(0);

  const [wheel2MustSpin, setWheel2MustSpin] = useState(false);
  const [wheel2WinnerIndex, setWheel2WinnerIndex] = useState(0);

  useEffect(() => {
    if (recipientsData.length > 0) {
      setRecipients(recipientsData);
      setLocations([...new Set(recipientsData.map((item) => item.loc))]);
    }
  }, [recipientsData]);

  useEffect(() => {
    if (doorPrizesData.length > 0) {
      setDoorPrizes(doorPrizesData);
    }
  }, [doorPrizesData]);

  const wheel1Data = locations.map((loc) => ({ option: loc }));
  const filteredRecipients = recipients.filter((r) => r.loc === selectedLoc);
  const wheel2Data = filteredRecipients.map((r) => ({ option: r.label }));

  const handleSpinWheel1 = () => {
    if (locations.length === 0) {
      Swal.fire("No locations available.");
      return;
    }
    const newWinnerIndex = Math.floor(Math.random() * locations.length);
    setWheel1WinnerIndex(newWinnerIndex);
    setWheel1MustSpin(true);
  };

  const handleSpinWheel2 = () => {
    if (filteredRecipients.length === 0) {
      Swal.fire("No recipients available for the selected location.");
      return;
    }
    const newWinnerIndex = Math.floor(
      Math.random() * filteredRecipients.length
    );
    setWheel2WinnerIndex(newWinnerIndex);
    setWheel2MustSpin(true);
  };

  const handleWinner = () => {
    const winnerName = wheel2Data[wheel2WinnerIndex].option;
    const prizeName = doorPrizes[prizeIndex]?.name || "a prize";
    const fw = "/fw.gif";

    Swal.fire({
      title: `Congratulations!<br/><br/>${winnerName} <br/> ${selectedLoc} <br/><br/>got ${prizeName}`,
      width: 600,
      padding: "3em",
      showDenyButton: true,
      confirmButtonText: "Remove this result",
      denyButtonText: "Keep this result",
      backdrop: `rgba(0,0,0,0.6) url("${fw}") left top`,
    }).then((result) => {
      setSelectedPrizeIndex((prev) => [...prev, prizeIndex]);

      if (result.isConfirmed) {
        const newRecipients = recipients.filter(
          (r) => !(r.label === winnerName && r.loc === selectedLoc)
        );
        setRecipients(newRecipients);

        const uniqueLocs = Array.from(
          new Set(newRecipients.map((item) => item.loc))
        );
        setLocations(uniqueLocs);

        if (!newRecipients.some((r) => r.loc === selectedLoc)) {
          setSelectedLoc(null);
        }
      }

      setSelectedLoc(null);
    });
  };

  return (
    <div className="max-h-screen flex items-center justify-center p-5">
      <div className="w-1/3 self-start">
        <div>Prize</div>
        <div className="flex gap-2 overflow-hidden scroll-auto w-full">
          {doorPrizes.map((doorPrize, index) => (
            <button
              key={index}
              className={`h-fit w-fit rounded-md px-2 py-1 ${
                index === prizeIndex
                  ? "bg-blue-700"
                  : selectedPrizeIndex.includes(index)
                  ? "bg-neutral-700"
                  : "bg-blue-300 text-black"
              }`}
              disabled={selectedPrizeIndex.includes(index)}
              onClick={() => setPrizeIndex(index)}
            >
              {doorPrize.name}
            </button>
          ))}
        </div>
      </div>
      <div className="flex-1 flex items-center flex-col justify-center max-h-full">
        {selectedLoc === null ? (
          <>
            {wheel1Data.length > 0 ? (
              <button onClick={handleSpinWheel1}>
                <Wheel
                  mustStartSpinning={wheel1MustSpin}
                  prizeNumber={wheel1WinnerIndex}
                  data={wheel1Data}
                  backgroundColors={["#3f51b5", "#ff9800"]}
                  textColors={["#ffffff"]}
                  fontSize={20}
                  outerBorderColor={"#fff"}
                  outerBorderWidth={5}
                  innerRadius={10}
                  onStopSpinning={() => {
                    setWheel1MustSpin(false);
                    setSelectedLoc(wheel1Data[wheel1WinnerIndex].option);
                  }}
                />
              </button>
            ) : (
              <p>Loading locations...</p>
            )}
          </>
        ) : (
          <>
            {wheel2Data.length > 0 ? (
              <button onClick={handleSpinWheel2}>
                <Wheel
                  mustStartSpinning={wheel2MustSpin}
                  prizeNumber={wheel2WinnerIndex}
                  data={wheel2Data}
                  backgroundColors={["#3f51b5", "#ff9800"]}
                  textColors={["#ffffff"]}
                  fontSize={10}
                  outerBorderColor={"#000"}
                  outerBorderWidth={5}
                  innerRadius={10}
                  onStopSpinning={() => {
                    setWheel2MustSpin(false);
                    handleWinner();
                  }}
                />
              </button>
            ) : (
              <p>No recipients available for {selectedLoc}</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
