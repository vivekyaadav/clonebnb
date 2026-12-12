"""Price calculation. All amounts are integer paise; fees are rounded to whole rupees."""

from dataclasses import asdict, dataclass

SERVICE_FEE_PCT = 14
TAX_PCT = 12


def pct_rounded_to_rupee(amount_paise: int, pct: int) -> int:
    """pct% of amount, rounded half-up to a whole rupee, in paise (integer math only)."""
    return (amount_paise * pct + 5_000) // 10_000 * 100


@dataclass(frozen=True)
class Price:
    nightly_rate: int
    nights: int
    subtotal: int
    cleaning_fee: int
    service_fee: int
    taxes: int
    total: int

    def as_dict(self) -> dict:
        return asdict(self)


def price_stay(nightly_rate: int, nights: int, cleaning_fee: int) -> Price:
    subtotal = nightly_rate * nights
    base = subtotal + cleaning_fee
    service_fee = pct_rounded_to_rupee(base, SERVICE_FEE_PCT)
    taxes = pct_rounded_to_rupee(base, TAX_PCT)
    return Price(
        nightly_rate=nightly_rate,
        nights=nights,
        subtotal=subtotal,
        cleaning_fee=cleaning_fee,
        service_fee=service_fee,
        taxes=taxes,
        total=base + service_fee + taxes,
    )
