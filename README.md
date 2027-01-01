# CT Slice Lab

CT Slice Lab is a research prototype for viewing head CT scans and
exploring two experimental models for intracranial hemorrhage. It supports
single-slice classification and binary hemorrhage segmentation of CT volumes.

[Live app](https://ct-slice-lab.vercel.app/) · [Methodology](https://ct-slice-lab.vercel.app/methodology)

## Use the app

| Input | What the app does |
| --- | --- |
| One CT DICOM slice (.dcm) | Opens the image and runs the PyTorch classifier. The viewer reports one overall hemorrhage score and five subtype scores: epidural, subdural, subarachnoid, intraparenchymal, and intraventricular. |
| A CT volume (.nii or .nii.gz) | Opens axial, coronal, and sagittal views with adjustable CT windowing. The segmentation model runs automatically, and bars above the slice slider show where it marked possible bleeding. |
| An optional NIfTI reference mask | Upload it under **Results** for the same CT volume. The original CT, reference annotation, and prediction share a slice slider. Dice for that volume is calculated once both masks are available. |

Use de-identified research files. The live app opens scans and runs both
models inside your browser, so files are never sent to a server. Opening
another scan or reloading the page clears the previous predictions. The
**Open a scan** page also has a published teaching scan to view without a file.

## Web app

The live site is built from [web/](web) with Vite, and
[ONNX Runtime Web](https://onnxruntime.ai/docs/tutorials/web/) runs the models.
To run it locally, use Node.js 22 or newer:

```bash
cd web
npm ci
npm run dev    # local site
npm test       # checks results against the Python code
```

Vercel redeploys the site on every push to `main`, using the build setup in
[vercel.json](vercel.json). For a new Vercel project, set the application
preset to **Other**.

After changing a checkpoint, export it for the browser and refresh the test data:

```bash
pip install -r src/requirements.txt onnx
python src/export_onnx.py
python web/tests/make_fixtures.py
```

## Run the Python app locally

The original Streamlit version runs the same models in Python.

Use Python 3.12 for the CPU environment below. From the repository root in
Windows PowerShell:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r src\requirements.txt
.\.venv\Scripts\python.exe -m streamlit run src\viewer_app.py --server.port 8503
```

Open [localhost:8503](http://localhost:8503/). The package list includes CPU
PyTorch and demo checkpoints are bundled under `assets/checkpoints/`.

## Data and models

- **Classification:** The bundled spatial CNN uses three CT contrast windows
  as input and returns six uncalibrated scores. It was trained on a subset
  of the [RSNA intracranial hemorrhage dataset](https://www.kaggle.com/competitions/rsna-intracranial-hemorrhage-detection).
- **Segmentation:** The deployed 2D U-Net predicts the center axial slice
  from a stack of three. The [Brain Hemorrhage Segmentation Dataset](https://huggingface.co/datasets/Wendy-Fly/BHSD)
  supplied 94 scan and mask pairs: 59 training volumes, 15 for threshold
  selection, and 20 test volumes. Reference masks combine hemorrhage subtypes
  into one foreground label.
- **Teaching image:** The multiplanar preview is adapted from
  [Spahr et al., Figure 1B](https://doi.org/10.3389/fnimg.2023.1157565)
  under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Segmentation evaluation

| Experiment | Training volumes | Original holdout (8) | Fresh holdout (12) |
| --- | ---: | ---: | ---: |
| Balanced pilot | 8 | 0.179 | — |
| Previous deployed CNN | 25 | 0.354 | 0.267 |
| CNN with adjacent slices | 25 | 0.359 | — |
| Context U-Net, small split | 25 | 0.311 | — |
| **Context U-Net, expanded split** | **59** | **0.495** | **0.351** |

Dice measures overlap with the reference mask, from 0 for no overlap to 1
for identical nonempty masks. The expanded U-Net averaged 67.1% voxel
precision and 45.3% voxel recall on the original holdout, and 53.3% precision
and 33.1% recall on the fresh holdout. Metrics are averaged per volume on
its native CT grid. The new model trained for eight epochs; its 0.80 cutoff
was selected on validation data before evaluating either holdout.

Both holdouts contain hemorrhage-positive BHSD volumes. They are separate
by archive identifier, but patient identity could not be independently
verified.

### CT-ICH: false alarms and a second hospital

The deployed model was also run on the 75 CT-ICH scans, which come from a
different hospital and were not used in its training.

| Scans without a bleed (39) | Scans | Share (95% interval) |
| --- | ---: | ---: |
| Anything marked | 34 | 87% (73% to 94%) |
| More than 0.5 mL marked | 22 | 56% (41% to 71%) |
| More than 1 mL marked | 18 | 46% (32% to 61%) |
| More than 5 mL marked | 11 | 28% (17% to 44%) |

On the 36 scans with a bleed, mean Dice was 0.252, with 32.9% voxel precision
and 26.8% voxel recall. These scans are from people with head injuries, so the
rates may differ in other groups. The app is for research and education only.

## Train and evaluate a model

Keep scans and masks under the ignored `data/` directory. Prepare a CSV
with columns `patient_id,scan,mask` and paths relative to the CSV. Pair each
NIfTI volume with a binary mask on the same spatial grid. Use the same
patient identifier for every scan belonging to that patient and keep the
test manifest separate from training and cutoff selection.

```powershell
.\.venv\Scripts\python.exe src\train_segmentation.py data\development.csv --architecture context-unet --epochs 8 --output models\ct-segmenter-context-expanded.pt
.\.venv\Scripts\python.exe src\evaluate_segmentation.py data\held-out.csv --checkpoint models\ct-segmenter-context-expanded.pt
.\.venv\Scripts\python.exe src\predict_segmentation.py data\scan.nii.gz outputs\prediction.nii.gz --checkpoint models\ct-segmenter-context-expanded.pt
```

The context U-Net predicts the center slice from three adjacent axial
slices. The trainer selects a mask cutoff on the validation partition. The
evaluator measures overlap against the annotations in the original voxel grid.

### Measure false alarms

[CT-ICH on PhysioNet](https://physionet.org/content/ct-ich/1.3.1/) includes
head CTs with no bleed. Request access there, sign its data use agreement, and
unzip it under the ignored `data/` directory. The agreement does not allow
sharing the scans, so run this locally and do not upload them to the hosted
app or other online services. Adjust the two paths if the folders differ.

```powershell
.\.venv\Scripts\python.exe src\evaluate_false_alarms.py data\ct-ich\ct_scans data\ct-ich\hemorrhage_diagnosis_raw_ct.csv
```

The script reports the share of no-bleed scans where the model marks anything,
and where it marks more than 0.5, 1, and 5 mL. Per-scan results go to the
ignored `outputs/` directory. These cutoffs are for reporting; choosing one
for use needs separate validation scans.

### Retrain with no-bleed scans

These two commands download the remaining BHSD volumes, set the splits, and
train a larger U-Net on BHSD plus CT-ICH scans with and without a bleed:

```powershell
.\.venv\Scripts\python.exe src\prepare_training_data.py
.\.venv\Scripts\python.exe src\train_expanded.py
```

The 20 BHSD test volumes and half of the CT-ICH scans stay out of training and
cutoff selection. Progress is saved after every epoch, so running the second
command again continues an interrupted run.

| Source file | Role |
| --- | --- |
| [web/src](web/src) | Live web app: scan reading, viewing, and in-browser models |
| [export_onnx.py](src/export_onnx.py) | Converts the checkpoints for the web app |
| [viewer_app.py](src/viewer_app.py) | Original Streamlit app for local use |
| [research_model.py](src/research_model.py) | Bundled DICOM classifier and preprocessing |
| [train_segmentation.py](src/train_segmentation.py) | Baseline and context segmentation training |
| [prepare_training_data.py](src/prepare_training_data.py) | Downloads and splits for the larger training run |
| [train_expanded.py](src/train_expanded.py) | Training with no-bleed scans |
| [predict_segmentation.py](src/predict_segmentation.py) | Mask inference and NIfTI export |
| [evaluate_segmentation.py](src/evaluate_segmentation.py) | Held-out segmentation metrics |
| [evaluate_false_alarms.py](src/evaluate_false_alarms.py) | False alarm rate on scans without a bleed |

The separate [RSNA training script](src/train_cnn.py) is a ResNet experiment
and writes a different checkpoint format from the bundled spatial CNN.
