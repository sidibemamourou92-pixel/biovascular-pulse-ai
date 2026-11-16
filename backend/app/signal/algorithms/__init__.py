"""Registry of rPPG algorithms. Each module is independent and documented."""

from app.signal.algorithms.base import AlgorithmInfo, AlgorithmOutput, RppgAlgorithm
from app.signal.algorithms.chrom import Chrom
from app.signal.algorithms.green import Green
from app.signal.algorithms.ica import Ica
from app.signal.algorithms.pos import Pos

ALGORITHMS: dict[str, RppgAlgorithm] = {"GREEN": Green(), "CHROM": Chrom(), "POS": Pos(), "ICA": Ica()}

__all__ = ["ALGORITHMS", "AlgorithmInfo", "AlgorithmOutput", "RppgAlgorithm"]
