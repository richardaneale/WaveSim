"""Extract experimental means, expanded uncertainties and published iVoF A."""
import csv, hashlib, io, json, pathlib, urllib.request, zipfile
path=pathlib.Path("data/a.zip")
path.parent.mkdir(exist_ok=True)
if not path.exists():
    urllib.request.urlretrieve("https://zenodo.org/records/15049542/files/Andersen_etal_2025.zip",path)
assert hashlib.sha256(path.read_bytes()).hexdigest()=="c4c096d13d83acae54d962b82692e609e58698ab1a3e032188b751c7c6f5d4c7"
data={}
with zipfile.ZipFile(path) as z:
    for wc in ["WC1","WC3","WC4"]:
        out=data[wc]={}
        for model in ["Exp","iVoF"]:
            suffix="" if model=="Exp" else "_A"
            name=f"Andersen_etal_2025/{model}/dataset/{model}_{wc}_surfaceElevation{suffix}.csv"
            with z.open(name) as f:
                rows=csv.reader(io.TextIOWrapper(f))
                next(rows);next(rows)
                values=[]
                for row in rows:
                    if float(row[0])>20:break
                    values.append(list(map(float,row)))
            if model=="Exp":
                assert len(values)==3001
                for key,j in [("lab",6),("unc",7)]:
                    out[key]=[[round((values[3*i//2][j+7*g]+values[(3*i+1)//2][j+7*g])/2,8)
                               for i in range(2001)] for g in range(20)]
            else:
                assert len(values)==(1921 if wc=="WC4" else 2000) and all(abs(r[0]-(i+1)/100)<1e-6 for i,r in enumerate(values))
                out["published"]=[[None]+[r[g+1] for r in values] for g in range(20)]
pathlib.Path("lab.js").write_text("globalThis.lab="+json.dumps(data,separators=(",",":"),allow_nan=True).replace("NaN","null"))
