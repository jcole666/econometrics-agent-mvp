from __future__ import annotations

import numpy as np
import pandas as pd

from sidecar.services.model_runner import run_model


def test_logit_and_probit_export_average_marginal_effects() -> None:
    rng = np.random.default_rng(42)
    n = 120
    x = rng.normal(size=n)
    latent = -0.1 + 0.9 * x + rng.normal(size=n)
    y = (latent > 0).astype(int)
    df = pd.DataFrame({"x": x, "y": y})

    logit = run_model(df, "Logit", "y", ["x"])
    assert logit.success
    assert logit.results is not None
    assert logit.results.marginal_effects
    ame_x = next(m for m in logit.results.marginal_effects if m.variable == "x")
    assert ame_x.coefficient is not None
    assert ame_x.std_error is not None

    probit = run_model(df, "Probit", "y", ["x"])
    assert probit.success
    assert probit.results is not None
    assert probit.results.marginal_effects
    probit_ame = next(m for m in probit.results.marginal_effects if m.variable == "x")
    assert probit_ame.coefficient is not None