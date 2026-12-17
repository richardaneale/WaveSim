"""Optional refresh from NOAA. Requires xlrd 2.0.2."""
import hashlib, json, pathlib, re, subprocess, xlrd

base = 'https://nctr.pmel.noaa.gov/benchmark/Laboratory/Laboratory_CanonicalBathymetry/'
cases = {}
for filename, height, checksum in [
    ('0.0185', '0.0185', 'e55d5c08e8882b28147436b6b4c5c50b79f73ba0fce42242c5a6f47a59314845'),
    ('0.03', '0.3', '52009f2af705b5c3a43bcd7149999042b7d1efc0db29913fffbb1d77dbc662f9')
]:
    url = base + 'CanonicalBathymetry_H_' + filename + '.xls'
    data = subprocess.check_output(['curl.exe', '-fsSL', url])
    if hashlib.sha256(data).hexdigest() != checksum:
        raise ValueError('NOAA workbook changed, review before importing ' + url)
    sheet = xlrd.open_workbook(file_contents=data).sheet_by_index(0)
    cases[height] = {
        re.search(r't=(\d+)', sheet.cell_value(0, col))[1]: [
            sheet.row_values(row)[col:col+2] for row in range(1, sheet.nrows)
            if sheet.cell_value(row, col) != ''
        ] for col in range(0, sheet.ncols, 2)
    }
pathlib.Path(__file__).with_name('noaa.json').write_text(json.dumps(cases))
