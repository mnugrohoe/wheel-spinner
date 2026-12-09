"use client";
import { useState, useEffect } from "react";
import * as XLSX from "xlsx";

interface Recipient {
  name: string;
  loc: string;
}

interface DoorPrize {
  no: number;
  name: string;
  qty: number; // jumlah hadiah yang tersedia
}

const fetchExcelData = async <T>(filePath: string): Promise<T[]> => {
  try {
    const response = await fetch(filePath);
    const arrayBuffer = await response.arrayBuffer();
    const workbook = XLSX.read(arrayBuffer, { type: "array" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    return XLSX.utils.sheet_to_json<T>(sheet); // Explicitly defining return type
  } catch (error) {
    console.error(`Error loading ${filePath}:`, error);
    return [];
  }
};

export function useExcelData() {
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [doorPrizes, setDoorPrizes] = useState<DoorPrize[]>([]);

  useEffect(() => {
    const loadData = async () => {
      // Mengambil data penerima dan mentransformasikannya sesuai tipe Recipient
      const recipientsData = await fetchExcelData<{
        name: string;
        loc: string;
      }>("/data/data_penerima.xlsx");

      // Mengambil data door prize dan memastikan field qty juga diambil
      const doorPrizesData = await fetchExcelData<{
        no: number;
        name: string;
        qty: number;
      }>("/data/data_doorprize.xlsx");

      setRecipients(recipientsData);
      setDoorPrizes(doorPrizesData);
    };

    loadData();
  }, []);

  console.log("recipients", recipients.length);
  console.log("doorPrizes", doorPrizes.length);
  return { recipients, doorPrizes };
}
