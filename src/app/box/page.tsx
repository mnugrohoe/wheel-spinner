"use client";
import { useExcelData } from "../UseExcelData";

export default function Box() {
  const { recipients: recipientsData } = useExcelData();
  return (
    <div className="h-screen grid grid-cols-12">
      {recipientsData.map((data, key) => (
        <div key={key}>
          <p className="text-xs">{data.name}</p>
        </div>
      ))}
    </div>
  );
}
