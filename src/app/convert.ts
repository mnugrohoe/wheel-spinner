// convert.ts
import * as fs from "fs";
import * as path from "path";
import * as XLSX from "xlsx";

// Define interfaces for your data (optional, but useful for TypeScript)
export interface Recipient {
  name: string;
  loc: string;
}

export interface DoorPrize {
  no: number | string;
  name: string;
}

// Helper function to convert an Excel file to JSON
const convertExcelToJson = <T>(fileRelativePath: string): T[] => {
  try {
    // Create the absolute path using process.cwd()
    const filePath = path.join(process.cwd(), fileRelativePath);

    // Read the file buffer synchronously
    const dataBuffer = fs.readFileSync(filePath);

    // Parse the workbook from the buffer
    const workbook = XLSX.read(dataBuffer, { type: "buffer" });

    // Get the first sheet name
    const sheetName = workbook.SheetNames[0];

    // Convert the sheet to JSON (defaulting empty cells to an empty string)
    const jsonData: T[] = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], {
      defval: "",
    });

    console.log(`Data loaded from ${fileRelativePath}:`, jsonData);
    return jsonData;
  } catch (error) {
    console.error(`Error reading ${fileRelativePath}:`, error);
    return [];
  }
};

// Using your old mapping logic as reference:
// Your old code did:
//   return jsonData.map((e) => ({ label: e.Name, loc: e.Loc }));
// Here we do the same for the recipients data.

export const recipientsData: Recipient[] = convertExcelToJson<Recipient>(
  "data/data_penerima.xlsx"
);

export const doorprizeData: DoorPrize[] = convertExcelToJson<DoorPrize>(
  "data/data_doorprize.xlsx"
);
