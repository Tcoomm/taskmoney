import * as XLSX from "xlsx";

import type { Category, Transaction } from "@/lib/types";
import { toNumber } from "@/lib/utils";

type ExportLabels = {
  income: string;
  expenses: string;
  movements: string;
  date: string;
  category: string;
  amount: string;
  currency: string;
  description: string;
  uncategorized: string;
};

export type ExcelExportMethod = "native-share" | "web-share" | "download";

function isMobileLike() {
  return typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
}

function arrayBufferToBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let index = 0; index < bytes.length; index += chunkSize) {
    const chunk = bytes.subarray(index, index + chunkSize);
    let chunkBinary = "";
    for (let chunkIndex = 0; chunkIndex < chunk.length; chunkIndex += 1) {
      chunkBinary += String.fromCharCode(chunk[chunkIndex]);
    }
    binary += chunkBinary;
  }
  return window.btoa(binary);
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function shareWithCapacitor(blob: Blob, fileName: string): Promise<boolean> {
  try {
    const [{ Capacitor }, { Filesystem, Directory }, { Share }] = await Promise.all([
      import("@capacitor/core"),
      import("@capacitor/filesystem"),
      import("@capacitor/share")
    ]);
    if (!Capacitor.isNativePlatform()) return false;

    const data = arrayBufferToBase64(await blob.arrayBuffer());
    const written = await Filesystem.writeFile({
      path: fileName,
      data,
      directory: Directory.Cache
    });
    await Share.share({
      title: "TaskMoney",
      text: fileName,
      url: written.uri,
      dialogTitle: "TaskMoney"
    });
    return true;
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      console.error(error);
    }
    return false;
  }
}

export async function exportTransactionsToExcel(
  transactions: Transaction[],
  categories: Category[],
  labels: ExportLabels
): Promise<ExcelExportMethod> {
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const incomes = transactions.filter((transaction) => transaction.type === "income");
  const expenses = transactions.filter((transaction) => transaction.type === "expense");
  const transfers = transactions.filter((transaction) => transaction.type === "transfer");
  const maxRows = Math.max(incomes.length, expenses.length, transfers.length);

  const rowFor = (transaction?: Transaction, withCategory = true) => {
    if (!transaction) return withCategory ? ["", "", "", "", ""] : ["", "", "", ""];
    const categoryName =
      categoryById.get(transaction.category_id ?? -1)?.name ??
      transaction.category?.name ??
      labels.uncategorized;
    const amount = toNumber(transaction.originalAmount ?? transaction.amount);
    const currency = transaction.originalCurrency ?? transaction.currency;
    const description = transaction.description?.trim() || transaction.title;
    return withCategory
      ? [transaction.date.slice(0, 10), categoryName, amount, currency, description]
      : [transaction.date.slice(0, 10), amount, currency, description];
  };

  const rows: Array<Array<string | number>> = [
    [labels.income, "", "", "", "", labels.expenses, "", "", "", "", labels.movements, "", "", ""],
    [
      labels.date,
      labels.category,
      labels.amount,
      labels.currency,
      labels.description,
      labels.date,
      labels.category,
      labels.amount,
      labels.currency,
      labels.description,
      labels.date,
      labels.amount,
      labels.currency,
      labels.description
    ]
  ];

  for (let index = 0; index < maxRows; index += 1) {
    rows.push([...rowFor(incomes[index]), ...rowFor(expenses[index]), ...rowFor(transfers[index], false)]);
  }

  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet["!cols"] = [
    { wch: 12 },
    { wch: 20 },
    { wch: 14 },
    { wch: 10 },
    { wch: 32 },
    { wch: 12 },
    { wch: 20 },
    { wch: 14 },
    { wch: 10 },
    { wch: 32 },
    { wch: 12 },
    { wch: 14 },
    { wch: 10 },
    { wch: 32 }
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "TaskMoney");
  const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  });
  const fileName = `taskmoney-transactions-${new Date().toISOString().slice(0, 10)}.xlsx`;
  if (isMobileLike() && (await shareWithCapacitor(blob, fileName))) {
    return "native-share";
  }

  const file = new File([blob], fileName, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "TaskMoney" });
      return "web-share";
    } catch {
      // Fall back to a regular download if native sharing is unavailable or cancelled.
    }
  }
  downloadBlob(blob, fileName);
  return "download";
}
