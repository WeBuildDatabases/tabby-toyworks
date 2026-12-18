"""Download the TabPFN 3.5 Fast checkpoint (open weights, about 330 MB) into checkpoints/."""
from huggingface_hub import hf_hub_download
print(hf_hub_download("Prior-Labs/tabpfn_3_5", "tabpfn-v3.5-fast-20260909.safetensors", local_dir="checkpoints"))
