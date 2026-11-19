'use strict';
const fs = require('fs');
const path = require('path');
const XLSX = require('../../scripts/vendor/xlsx');

function workbook(file, sheets) {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  fs.writeFileSync(file, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
  return file;
}

function modelInventory(work, format) {
  const file = path.join(work, format === 'csv' ? 'inventory.csv' : 'inventory.xlsx');
  if (format === 'rvtools') return workbook(file, {
    vInfo: [
      ['VM', 'CPUs', 'Memory', 'OS according to the configuration file', 'Total disk capacity MiB', 'Disks', 'VM ID'],
      ['web-01', 2, 8192, 'Ubuntu Linux (64-bit)', 65536, 1, 'vm-1'],
      ['app-02', 4, 16384, 'Microsoft Windows Server 2022', 196608, 2, 'vm-2']
    ],
    vDisk: [
      ['VM', 'VM ID', 'Capacity MiB'],
      ['app-02', 'vm-2', 65536], ['web-01', 'vm-1', 65536], ['app-02', 'vm-2', 131072]
    ]
  });
  const rows = [
    ['Guest OS', 'RAM (MiB)', 'Server Name', 'CPU Count', 'Disk Sizes (GiB)'],
    ['Ubuntu Linux', 8192, 'web-01', 2, '64'],
    ['Microsoft Windows Server 2022', 16384, 'app-02', 4, '64;128']
  ];
  if (format === 'regions') {
    rows[0].push('Target Azure Region');
    rows[1].push('');
    rows[2].push('West Europe');
  }
  if (format === 'csv') fs.writeFileSync(file, rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n'));
  else workbook(file, { Inventory: [['Capacity inventory'], [], ...rows] });
  return file;
}

module.exports = { workbook, modelInventory };
