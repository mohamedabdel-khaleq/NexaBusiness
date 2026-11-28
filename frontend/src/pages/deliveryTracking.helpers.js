export function getDriverLocationFreshness(
  locationUpdatedAt,
  deliveryCreatedAt
) {
  if (!locationUpdatedAt || !deliveryCreatedAt) return "unknown";

  const locationTime = new Date(locationUpdatedAt).getTime();
  const deliveryTime = new Date(deliveryCreatedAt).getTime();

  if (!Number.isFinite(locationTime) || !Number.isFinite(deliveryTime)) {
    return "unknown";
  }

  return locationTime < deliveryTime ? "stale" : "current";
}

export function getTrackingArrivalInfo(
  status,
  deliveredAt,
  estimatedDeliveryTime
) {
  if (status !== "DELIVERED") {
    return {
      label: "Estimated arrival",
      timestamp: estimatedDeliveryTime,
    };
  }

  const completedTime = deliveredAt ? new Date(deliveredAt).getTime() : NaN;

  if (!Number.isFinite(completedTime)) {
    return {
      label: "Delivery status",
      message: "Delivery completed",
    };
  }

  return {
    label: "Completed",
    timestamp: deliveredAt,
  };
}
